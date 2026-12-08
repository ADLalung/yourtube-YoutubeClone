import crypto from "crypto";
import mongoose from "mongoose";
import users from "../Models/Auth.js";
import LoginRecord from "../Models/LoginRecord.js";
import OtpChallenge from "../Models/OtpChallenge.js";
import TrustedDevice from "../Models/TrustedDevice.js";
import { getAdaptiveThemeForIST } from "../utils/istTheme.js";
import { parseUserAgent } from "../utils/deviceParser.js";
import { resolveLocationFromRequest } from "../utils/ipGeo.js";
import { generateSessionToken } from "../middleware/authMiddleware.js";
import {
  generateChallengeToken,
  generateOtpCode,
  hashOtp,
  maskEmail,
  maskPhone,
  sendOtpEmail,
  sendOtpSms,
  verifyOtpHash,
} from "../services/otpService.js";

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes

const checkSubscriptionExpiry = async (userDoc) => {
  if (
    userDoc.subscriptionTier !== "Free" &&
    userDoc.subscriptionExpiresAt &&
    new Date() > new Date(userDoc.subscriptionExpiresAt)
  ) {
    userDoc.subscriptionTier = "Free";
    userDoc.subscriptionStatus = "expired";
    userDoc.autoRenew = false;
    await userDoc.save();
  }
};

const computeTriggerReasons = async ({
  userId,
  deviceId,
  deviceInfo,
  geo,
}) => {
  const reasons = [];

  // Check if there was a previously trusted device that expired
  const expiredTrust = await TrustedDevice.findOne({
    userId,
    deviceId,
    browserName: deviceInfo.browserName,
    ipAddress: geo.ipAddress,
    city: geo.city,
    state: geo.state,
    revoked: false,
    expiresAt: { $lte: new Date() },
  });
  if (expiredTrust) {
    reasons.push("trust_expired");
  }

  const priorSuccessful = await LoginRecord.find({
    userId,
    status: { $in: ["success", "signed_out"] },
  })
    .sort({ loginTimestamp: -1 })
    .limit(50)
    .lean();

  if (priorSuccessful.length === 0) {
    reasons.push("new_device", "new_browser", "new_ip");
    return reasons;
  }

  const seenBrowsers = new Set(priorSuccessful.map((r) => r.browserName));
  const seenDevices = new Set(priorSuccessful.map((r) => r.deviceId));
  const seenIps = new Set(priorSuccessful.map((r) => r.ipAddress));
  const seenCities = new Set(priorSuccessful.map((r) => r.city));
  const seenStates = new Set(priorSuccessful.map((r) => r.state));

  if (!seenBrowsers.has(deviceInfo.browserName)) {
    reasons.push("new_browser");
  }
  if (!seenDevices.has(deviceId)) {
    reasons.push("new_device");
  }
  if (!seenIps.has(geo.ipAddress)) {
    reasons.push("new_ip");
  }
  if (!seenCities.has(geo.city)) {
    reasons.push("new_city");
  } else if (!seenStates.has(geo.state)) {
    reasons.push("new_state");
  }

  if (reasons.length === 0) {
    reasons.push("untrusted_device");
  }

  return reasons;
};

const dispatchOtpForChallenge = async ({
  user,
  channel,
  otp,
  loginRecord,
}) => {
  if (channel === "sms" && user.phoneNumber) {
    const res = await sendOtpSms({
      to: user.phoneNumber,
      otp,
      loginDetails: loginRecord,
    });
    return {
      channel: "sms",
      destination: user.phoneNumber,
      maskedDestination: maskPhone(user.phoneNumber),
      dispatchResult: res,
    };
  }

  const res = await sendOtpEmail({
    to: user.email,
    userName: user.name,
    otp,
    loginDetails: loginRecord,
  });
  return {
    channel: "email",
    destination: user.email,
    maskedDestination: maskEmail(user.email),
    dispatchResult: res,
  };
};

export const login = async (req, res) => {
  const {
    email,
    name,
    image,
    authMethod = "google",
    deviceId,
    clientHints = {},
    preferredOtpChannel,
  } = req.body;

  if (!email) {
    return res.status(400).json({ message: "Email is required" });
  }

  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: "Database is not connected. Please check DB_URL and MongoDB Atlas network access.",
    });
  }

  const normalizedEmail = String(email).trim().toLowerCase();

  try {
    const [geo, deviceInfo] = await Promise.all([
      resolveLocationFromRequest(req),
      Promise.resolve(parseUserAgent(req.headers["user-agent"], clientHints)),
    ]);

    const effectiveDeviceId =
      deviceId && String(deviceId).trim()
        ? String(deviceId).trim()
        : `fp_${crypto
            .createHash("sha256")
            .update(
              `${deviceInfo.browserName}|${deviceInfo.os}|${deviceInfo.deviceType}|${deviceInfo.deviceModel}`
            )
            .digest("hex")
            .slice(0, 16)}`;

    let user = await users.findOne({ email: normalizedEmail });
    const adaptiveTheme = getAdaptiveThemeForIST();

    if (!user) {
      user = await users.create({
        email: normalizedEmail,
        name: name || normalizedEmail.split("@")[0],
        image: image || "https://github.com/shadcn.png",
        themePreference: adaptiveTheme,
        themeSource: "auto",
      });
    } else {
      await checkSubscriptionExpiry(user);

      // Update profile image/name if missing
      let modified = false;
      if (!user.name && name) {
        user.name = name;
        modified = true;
      }
      if (!user.image && image) {
        user.image = image;
        modified = true;
      }

      // Apply IST time-based theme automatically unless user saved a manual preference
      if (user.themeSource !== "manual") {
        user.themePreference = adaptiveTheme;
        user.themeSource = "auto";
        modified = true;
      }

      if (modified) {
        await user.save();
      }
    }

    const now = new Date();

    // Check if current browser, device, IP, city, and state match an active trusted device
    const matchingTrustedDevice = await TrustedDevice.findOne({
      userId: user._id,
      deviceId: effectiveDeviceId,
      browserName: deviceInfo.browserName,
      os: deviceInfo.os,
      deviceType: deviceInfo.deviceType,
      ipAddress: geo.ipAddress,
      city: geo.city,
      state: geo.state,
      revoked: false,
      expiresAt: { $gt: now },
    });

    if (matchingTrustedDevice) {
      matchingTrustedDevice.lastUsedAt = now;
      matchingTrustedDevice.browserVersion = deviceInfo.browserVersion;
      await matchingTrustedDevice.save();

      const sessionId = crypto.randomUUID();
      const loginRecord = await LoginRecord.create({
        userId: user._id,
        email: user.email,
        status: "success",
        authMethod,
        otpRequired: false,
        otpTriggerReasons: [],
        otpChannel: "none",
        otpVerified: true,
        deviceId: effectiveDeviceId,
        ipAddress: geo.ipAddress,
        browserName: deviceInfo.browserName,
        browserVersion: deviceInfo.browserVersion,
        os: deviceInfo.os,
        osVersion: deviceInfo.osVersion,
        deviceType: deviceInfo.deviceType,
        deviceModel: deviceInfo.deviceModel,
        userAgent: deviceInfo.userAgent,
        city: geo.city,
        state: geo.state,
        country: geo.country,
        latitude: geo.latitude,
        longitude: geo.longitude,
        approximateLocation: geo.approximateLocation,
        themeApplied: user.themePreference,
        sessionId,
        sessionActive: true,
        trustedDeviceId: matchingTrustedDevice._id,
        loginTimestamp: now,
        lastActivityAt: now,
      });

      user.lastLoginAt = now;
      user.lastLoginIp = geo.ipAddress;
      user.lastLoginCity = geo.city;
      user.lastLoginState = geo.state;
      user.lastLoginCountry = geo.country;
      await user.save();

      const token = generateSessionToken({
        userId: user._id,
        sessionId,
        email: user.email,
      });

      return res.status(200).json({
        requiresOtp: false,
        result: user,
        token,
        sessionId,
        loginRecord,
      });
    }

    // New browser, new device, new IP, or different city/state -> Require OTP verification
    const triggerReasons = await computeTriggerReasons({
      userId: user._id,
      deviceId: effectiveDeviceId,
      deviceInfo,
      geo,
    });

    const requestedChannel =
      preferredOtpChannel === "sms" && user.phoneNumber ? "sms" : "email";

    const loginRecord = await LoginRecord.create({
      userId: user._id,
      email: user.email,
      status: "otp_pending",
      authMethod,
      otpRequired: true,
      otpTriggerReasons: triggerReasons,
      otpChannel: requestedChannel,
      deviceId: effectiveDeviceId,
      ipAddress: geo.ipAddress,
      browserName: deviceInfo.browserName,
      browserVersion: deviceInfo.browserVersion,
      os: deviceInfo.os,
      osVersion: deviceInfo.osVersion,
      deviceType: deviceInfo.deviceType,
      deviceModel: deviceInfo.deviceModel,
      userAgent: deviceInfo.userAgent,
      city: geo.city,
      state: geo.state,
      country: geo.country,
      latitude: geo.latitude,
      longitude: geo.longitude,
      approximateLocation: geo.approximateLocation,
      themeApplied: user.themePreference,
      sessionActive: false,
      loginTimestamp: now,
      lastActivityAt: now,
    });

    const otp = generateOtpCode();
    const challengeToken = generateChallengeToken();

    const { channel, destination, maskedDestination, dispatchResult } =
      await dispatchOtpForChallenge({
        user,
        channel: requestedChannel,
        otp,
        loginRecord,
      });

    if (!dispatchResult?.success) {
      loginRecord.status = "otp_failed";
      await loginRecord.save();
      return res.status(502).json({
        message: `Could not send verification ${channel === "sms" ? "SMS" : "email"}: ${dispatchResult?.error || "Provider error"}. Please check server SMTP/SMS configuration.`,
      });
    }

    loginRecord.otpChannel = channel;
    loginRecord.otpDestination = maskedDestination;
    await loginRecord.save();

    await OtpChallenge.create({
      userId: user._id,
      loginRecordId: loginRecord._id,
      challengeToken,
      otpHash: hashOtp(challengeToken, otp),
      channel,
      destination,
      maskedDestination,
      expiresAt: new Date(Date.now() + OTP_EXPIRY_MS),
    });

    const includeDevPreview =
      Boolean(dispatchResult?.simulated) &&
      process.env.DISABLE_SIMULATED_OTP_PREVIEW !== "true";

    return res.status(200).json({
      requiresOtp: true,
      challengeToken,
      otpChannel: channel,
      maskedDestination,
      availableChannels: {
        email: maskEmail(user.email),
        sms: user.phoneNumber ? maskPhone(user.phoneNumber) : null,
      },
      triggerReasons,
      loginContext: {
        ipAddress: geo.ipAddress,
        browserName: deviceInfo.browserName,
        browserVersion: deviceInfo.browserVersion,
        os: deviceInfo.os,
        osVersion: deviceInfo.osVersion,
        deviceType: deviceInfo.deviceType,
        deviceModel: deviceInfo.deviceModel,
        city: geo.city,
        state: geo.state,
        country: geo.country,
        approximateLocation: geo.approximateLocation,
        loginTimestamp: loginRecord.loginTimestamp,
      },
      defaultTrustDays:
        user.trustedDeviceDurationDays ||
        Number(process.env.TRUSTED_DEVICE_DEFAULT_DAYS) ||
        30,
      themePreview: user.themePreference,
      ...(includeDevPreview
        ? {
            devPreview: {
              otp,
              etherealUrl: dispatchResult?.previewUrl || null,
            },
          }
        : {}),
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({ message: "Login failed. Please try again." });
  }
};

export const verifyOtp = async (req, res) => {
  const { challengeToken, otp, trustDevice = true, trustDurationDays } = req.body;

  if (!challengeToken || !otp) {
    return res
      .status(400)
      .json({ message: "Challenge token and OTP code are required." });
  }

  try {
    const challenge = await OtpChallenge.findOne({ challengeToken });
    if (!challenge) {
      return res.status(404).json({ message: "Verification session not found." });
    }

    if (challenge.verified) {
      return res
        .status(400)
        .json({ message: "This verification code has already been used." });
    }

    const loginRecord = await LoginRecord.findById(challenge.loginRecordId);

    if (new Date() > new Date(challenge.expiresAt)) {
      if (loginRecord && loginRecord.status === "otp_pending") {
        loginRecord.otpFailedAttempts += 1;
        loginRecord.otpFailureLogs.push({
          attemptedAt: new Date(),
          reason: "OTP expired",
        });
        loginRecord.status = "otp_failed";
        await loginRecord.save();
      }
      return res
        .status(400)
        .json({ message: "OTP has expired. Please request a new code." });
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      return res.status(429).json({
        message: "Maximum OTP attempts exceeded. Please sign in again.",
        locked: true,
        remainingAttempts: 0,
      });
    }

    const isValid = verifyOtpHash(challengeToken, otp, challenge.otpHash);
    if (!isValid) {
      challenge.attempts += 1;
      await challenge.save();

      const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
      const locked = remaining === 0;

      if (loginRecord) {
        loginRecord.otpFailedAttempts += 1;
        loginRecord.otpFailureLogs.push({
          attemptedAt: new Date(),
          reason: locked
            ? "Invalid OTP code (max attempts reached)"
            : "Invalid OTP code",
        });
        if (locked) {
          loginRecord.status = "otp_failed";
        }
        await loginRecord.save();
      }

      return res.status(locked ? 429 : 400).json({
        message: locked
          ? "Maximum OTP attempts exceeded. Please sign in again."
          : `Invalid OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
        remainingAttempts: remaining,
        locked,
      });
    }

    // OTP is valid
    const now = new Date();
    challenge.verified = true;
    await challenge.save();

    const user = await users.findById(challenge.userId);
    if (!user) {
      return res.status(404).json({ message: "User account not found." });
    }
    await checkSubscriptionExpiry(user);

    let trustedDeviceDoc = null;
    if (trustDevice !== false && loginRecord) {
      const configuredDays = Math.min(
        365,
        Math.max(
          1,
          Number(trustDurationDays) ||
            user.trustedDeviceDurationDays ||
            Number(process.env.TRUSTED_DEVICE_DEFAULT_DAYS) ||
            30
        )
      );
      const expiresAt = new Date(now.getTime() + configuredDays * 86400000);
      const deviceLabel = `${loginRecord.browserName}${
        loginRecord.browserVersion ? ` ${loginRecord.browserVersion.split(".")[0]}` : ""
      } on ${loginRecord.os} (${loginRecord.deviceType})`;

      trustedDeviceDoc = await TrustedDevice.findOneAndUpdate(
        {
          userId: user._id,
          deviceId: loginRecord.deviceId,
          browserName: loginRecord.browserName,
          ipAddress: loginRecord.ipAddress,
          city: loginRecord.city,
          state: loginRecord.state,
        },
        {
          $set: {
            deviceLabel,
            browserVersion: loginRecord.browserVersion,
            os: loginRecord.os,
            osVersion: loginRecord.osVersion,
            deviceType: loginRecord.deviceType,
            deviceModel: loginRecord.deviceModel,
            country: loginRecord.country,
            approximateLocation: loginRecord.approximateLocation,
            trustDurationDays: configuredDays,
            trustedAt: now,
            expiresAt,
            lastUsedAt: now,
            revoked: false,
            revokedAt: null,
          },
        },
        { new: true, upsert: true }
      );
    }

    const sessionId = crypto.randomUUID();
    if (loginRecord) {
      loginRecord.status = "success";
      loginRecord.otpVerified = true;
      loginRecord.otpVerifiedAt = now;
      loginRecord.sessionId = sessionId;
      loginRecord.sessionActive = true;
      loginRecord.lastActivityAt = now;
      if (trustedDeviceDoc) {
        loginRecord.trustedDeviceId = trustedDeviceDoc._id;
      }
      await loginRecord.save();
    }

    user.lastLoginAt = now;
    if (loginRecord) {
      user.lastLoginIp = loginRecord.ipAddress;
      user.lastLoginCity = loginRecord.city;
      user.lastLoginState = loginRecord.state;
      user.lastLoginCountry = loginRecord.country;
    }
    await user.save();

    const token = generateSessionToken({
      userId: user._id,
      sessionId,
      email: user.email,
    });

    return res.status(200).json({
      success: true,
      result: user,
      token,
      sessionId,
      trustedDevice: trustedDeviceDoc,
      loginRecord,
    });
  } catch (error) {
    console.error("OTP verification error:", error);
    return res.status(500).json({ message: "Failed to verify OTP." });
  }
};

export const resendOtp = async (req, res) => {
  const { challengeToken, channel } = req.body;

  if (!challengeToken) {
    return res.status(400).json({ message: "Challenge token is required." });
  }

  try {
    const challenge = await OtpChallenge.findOne({ challengeToken });
    if (!challenge) {
      return res.status(404).json({ message: "Verification session not found." });
    }
    if (challenge.verified) {
      return res.status(400).json({ message: "Session is already verified." });
    }
    if (challenge.resendCount >= 5) {
      return res
        .status(429)
        .json({ message: "Too many resend requests. Please sign in again." });
    }

    const user = await users.findById(challenge.userId);
    const loginRecord = await LoginRecord.findById(challenge.loginRecordId);
    if (!user || !loginRecord) {
      return res.status(404).json({ message: "Account or login record not found." });
    }

    const requestedChannel = channel || challenge.channel;
    if (requestedChannel === "sms" && !user.phoneNumber) {
      return res.status(400).json({
        message: "No mobile number is registered on this account.",
      });
    }

    const otp = generateOtpCode();
    const dispatched = await dispatchOtpForChallenge({
      user,
      channel: requestedChannel,
      otp,
      loginRecord,
    });

    if (!dispatched.dispatchResult?.success) {
      return res.status(502).json({
        message: `Could not resend verification ${dispatched.channel === "sms" ? "SMS" : "email"}: ${dispatched.dispatchResult?.error || "Provider error"}.`,
      });
    }

    challenge.otpHash = hashOtp(challengeToken, otp);
    challenge.channel = dispatched.channel;
    challenge.destination = dispatched.destination;
    challenge.maskedDestination = dispatched.maskedDestination;
    challenge.attempts = 0;
    challenge.resendCount += 1;
    challenge.expiresAt = new Date(Date.now() + OTP_EXPIRY_MS);
    await challenge.save();

    loginRecord.otpChannel = dispatched.channel;
    loginRecord.otpDestination = dispatched.maskedDestination;
    await loginRecord.save();

    const includeDevPreview =
      Boolean(dispatched.dispatchResult?.simulated) &&
      process.env.DISABLE_SIMULATED_OTP_PREVIEW !== "true";

    return res.status(200).json({
      success: true,
      otpChannel: dispatched.channel,
      maskedDestination: dispatched.maskedDestination,
      ...(includeDevPreview
        ? {
            devPreview: {
              otp,
              etherealUrl: dispatched.dispatchResult?.previewUrl || null,
            },
          }
        : {}),
    });
  } catch (error) {
    console.error("Resend OTP error:", error);
    return res.status(500).json({ message: "Failed to resend OTP." });
  }
};

export const getSession = async (req, res) => {
  try {
    const user = await users.findById(req.auth.userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    await checkSubscriptionExpiry(user);
    return res.status(200).json({
      result: user,
      sessionId: req.auth.sessionId,
    });
  } catch (error) {
    console.error("Get session error:", error);
    return res.status(500).json({ message: "Failed to load session" });
  }
};

export const logoutSession = async (req, res) => {
  try {
    await LoginRecord.updateOne(
      {
        userId: req.auth.userId,
        sessionId: req.auth.sessionId,
        sessionActive: true,
      },
      {
        $set: {
          sessionActive: false,
          status: "signed_out",
          revokedAt: new Date(),
        },
      }
    );
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Logout session error:", error);
    return res.status(500).json({ message: "Failed to sign out session" });
  }
};

export const updateThemePreference = async (req, res) => {
  const { id: _id } = req.params;
  const { theme, source = "manual" } = req.body;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  if (String(req.auth.userId) !== String(_id)) {
    return res.status(403).json({ message: "Forbidden" });
  }

  try {
    const user = await users.findById(_id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (source === "auto") {
      user.themeSource = "auto";
      user.themePreference = getAdaptiveThemeForIST();
    } else {
      if (!["light", "dark"].includes(theme)) {
        return res.status(400).json({ message: "Theme must be 'light' or 'dark'" });
      }
      user.themeSource = "manual";
      user.themePreference = theme;
    }
    user.themeUpdatedAt = new Date();
    await user.save();

    return res.status(200).json({ success: true, result: user });
  } catch (error) {
    console.error("Theme update error:", error);
    return res.status(500).json({ message: "Failed to update theme preference" });
  }
};

export const updateProfile = async (req, res) => {
  const { id: _id } = req.params;
  const { channelname, description } = req.body;
  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(500).json({ message: "User unavailable..." });
  }

  try {
    const updatedata = await users.findByIdAndUpdate(
      _id,
      {
        $set: {
          channelname: channelname,
          description: description,
        },
      },
      { new: true }
    );
    return res.status(201).json(updatedata);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const getUserProfile = async (req, res) => {
  const { id: _id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }

  try {
    const user = await users.findById(_id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    await checkSubscriptionExpiry(user);

    return res.status(200).json({ result: user });
  } catch (error) {
    console.error("Error fetching user profile:", error);
    return res.status(500).json({ message: "Failed to fetch user profile" });
  }
};
