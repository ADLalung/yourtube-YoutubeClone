import crypto from "crypto";
import nodemailer from "nodemailer";
import {
  createTransporter,
  getEmailTransporterMode,
  isRealEmailConfigured,
} from "./emailService.js";

const getOtpSecret = () =>
  process.env.OTP_SECRET || process.env.JWT_SECRET || "yourtube-otp-hmac-secret";

export const generateOtpCode = () => {
  return String(crypto.randomInt(100000, 1000000));
};

export const generateChallengeToken = () => {
  return crypto.randomBytes(32).toString("hex");
};

export const hashOtp = (challengeToken, otp) => {
  return crypto
    .createHmac("sha256", getOtpSecret())
    .update(`${challengeToken}:${String(otp).trim()}`)
    .digest("hex");
};

export const verifyOtpHash = (challengeToken, inputOtp, storedHash) => {
  const candidate = hashOtp(challengeToken, inputOtp);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(String(storedHash || ""), "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

export const maskEmail = (email = "") => {
  const [local, domain] = String(email).split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
};

export const maskPhone = (phone = "") => {
  const cleaned = String(phone).trim();
  if (cleaned.length <= 4) return "****";
  return `${cleaned.slice(0, Math.min(3, cleaned.length - 4))}******${cleaned.slice(-4)}`;
};

const generateOtpEmailHtml = ({ userName, otp, loginDetails }) => {
  const browser = `${loginDetails.browserName || "Unknown"} ${loginDetails.browserVersion || ""}`.trim();
  const os = `${loginDetails.os || "Unknown"} ${loginDetails.osVersion || ""}`.trim();
  const device = `${loginDetails.deviceType || "Desktop"}${
    loginDetails.deviceModel && loginDetails.deviceModel !== "Unavailable"
      ? ` (${loginDetails.deviceModel})`
      : ""
  }`;
  const location =
    loginDetails.approximateLocation ||
    [loginDetails.city, loginDetails.state, loginDetails.country]
      .filter(Boolean)
      .join(", ");
  const timestamp = new Date(loginDetails.loginTimestamp || Date.now()).toLocaleString(
    "en-IN",
    { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }
  );

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>YourTube Security Verification Code</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#f3f4f6; padding:24px; color:#111827;">
  <div style="max-width:560px; margin:0 auto; background:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e5e7eb;">
    <div style="background:#dc2626; color:#ffffff; padding:24px; text-align:center;">
      <h1 style="margin:0; font-size:22px;">YourTube Account Security</h1>
      <p style="margin:6px 0 0 0; font-size:13px; opacity:0.9;">New Sign-In Verification Required</p>
    </div>
    <div style="padding:28px;">
      <p style="margin-top:0;">Hello <strong>${userName || "User"}</strong>,</p>
      <p style="color:#4b5563; line-height:1.5;">
        We detected a sign-in attempt from a new browser, device, IP address, or location. Enter the verification code below to continue:
      </p>
      <div style="margin:24px 0; text-align:center; background:#f9fafb; border:1px dashed #d1d5db; border-radius:10px; padding:18px;">
        <span style="font-size:32px; font-weight:800; letter-spacing:8px; color:#111827; font-family:monospace;">${otp}</span>
        <p style="margin:8px 0 0 0; font-size:12px; color:#6b7280;">Valid for 10 minutes. Do not share this code with anyone.</p>
      </div>
      <div style="background:#f9fafb; border-radius:8px; padding:16px; font-size:13px; color:#374151;">
        <p style="margin:0 0 8px 0; font-weight:700;">Login Attempt Details</p>
        <p style="margin:4px 0;"><strong>Browser:</strong> ${browser}</p>
        <p style="margin:4px 0;"><strong>Operating System:</strong> ${os}</p>
        <p style="margin:4px 0;"><strong>Device:</strong> ${device}</p>
        <p style="margin:4px 0;"><strong>IP Address:</strong> ${loginDetails.ipAddress || "Unknown"}</p>
        <p style="margin:4px 0;"><strong>Location:</strong> ${location || "Unknown"}</p>
        <p style="margin:4px 0;"><strong>Time (IST):</strong> ${timestamp} IST</p>
      </div>
      <p style="margin-top:20px; font-size:12px; color:#6b7280;">
        If you did not attempt to sign in, please secure your account immediately from the Account Security page.
      </p>
    </div>
  </div>
</body>
</html>
  `;
};

export const sendOtpEmail = async ({ to, userName, otp, loginDetails }) => {
  try {
    const transporter = await createTransporter();
    const html = generateOtpEmailHtml({ userName, otp, loginDetails });

    const info = await transporter.sendMail({
      from: `"YourTube Security" <${process.env.EMAIL_FROM || "security@yourtube.com"}>`,
      to,
      subject: `YourTube Verification Code: ${otp}`,
      text: `Your YourTube verification code is ${otp}. Valid for 10 minutes. Login from ${loginDetails.browserName} on ${loginDetails.os} (${loginDetails.ipAddress}, ${loginDetails.city}).`,
      html,
    });

    const previewUrl = nodemailer.getTestMessageUrl
      ? nodemailer.getTestMessageUrl(info)
      : null;

    const realConfigured = isRealEmailConfigured();
    const mode = getEmailTransporterMode();
    if (!realConfigured) {
      console.log(`[OTP EMAIL - ${mode.toUpperCase()}] To: ${to} | OTP: ${otp}`);
      if (previewUrl) console.log(`[OTP EMAIL PREVIEW URL] ${previewUrl}`);
    }

    return {
      success: true,
      simulated: !realConfigured,
      previewUrl: previewUrl || null,
      messageId: info.messageId,
    };
  } catch (error) {
    console.error("Failed to send OTP email:", error.message);
    return {
      success: false,
      simulated: !isRealEmailConfigured(),
      error: error.message,
      previewUrl: null,
    };
  }
};

export const isRealSmsConfigured = () =>
  Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      process.env.TWILIO_PHONE_NUMBER
  );

export const sendOtpSms = async ({ to, otp, loginDetails }) => {
  const message = `YourTube Security: Your OTP is ${otp} (valid 10 min) for login from ${loginDetails.browserName} (${loginDetails.city || loginDetails.ipAddress}).`;

  if (isRealSmsConfigured()) {
    try {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const token = process.env.TWILIO_AUTH_TOKEN;
      const from = process.env.TWILIO_PHONE_NUMBER;
      const auth = Buffer.from(`${sid}:${token}`).toString("base64");

      const body = new URLSearchParams({
        To: to,
        From: from,
        Body: message,
      });

      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
          signal: AbortSignal.timeout(5000),
        }
      );

      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Twilio error ${resp.status}: ${errText}`);
      }

      const data = await resp.json();
      return {
        success: true,
        simulated: false,
        messageId: data.sid,
      };
    } catch (error) {
      console.error("Twilio SMS dispatch failed:", error.message);
      return {
        success: false,
        simulated: false,
        error: error.message,
      };
    }
  }

  // Resilient simulated SMS mode when Twilio credentials are not configured
  console.log(`[OTP SMS - SIMULATED] To: ${to} | Message: ${message}`);
  return {
    success: true,
    simulated: true,
    messageId: `sms_sim_${Date.now()}`,
  };
};
