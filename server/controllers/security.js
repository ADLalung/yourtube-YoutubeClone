import mongoose from "mongoose";
import users from "../Models/Auth.js";
import LoginRecord from "../Models/LoginRecord.js";
import TrustedDevice from "../Models/TrustedDevice.js";

export const getSecurityOverview = async (req, res) => {
  try {
    const userId = req.auth.userId;
    const currentSessionId = req.auth.sessionId;

    const [user, loginHistory, trustedDevices] = await Promise.all([
      users.findById(userId).lean(),
      LoginRecord.find({ userId })
        .sort({ loginTimestamp: -1 })
        .limit(100)
        .lean(),
      TrustedDevice.find({ userId })
        .sort({ trustedAt: -1 })
        .lean(),
    ]);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const now = new Date();

    const formattedHistory = loginHistory.map((record) => ({
      ...record,
      isCurrentSession: Boolean(
        record.sessionId && record.sessionId === currentSessionId && record.sessionActive
      ),
    }));

    const activeSessions = formattedHistory.filter((r) => r.sessionActive && r.status === "success");

    const formattedTrustedDevices = trustedDevices.map((td) => {
      const isExpired = new Date(td.expiresAt) <= now;
      const trustStatus = td.revoked
        ? "revoked"
        : isExpired
        ? "expired"
        : "active";
      return {
        ...td,
        trustStatus,
      };
    });

    const totalFailedOtpAttempts = loginHistory.reduce(
      (sum, r) => sum + (r.otpFailedAttempts || 0),
      0
    );

    const securityStats = {
      totalLoginAttempts: loginHistory.length,
      successfulLogins: loginHistory.filter(
        (r) => r.status === "success" || r.status === "signed_out" || r.status === "revoked"
      ).length,
      failedOtpAttempts: totalFailedOtpAttempts,
      activeSessionsCount: activeSessions.length,
      activeTrustedDevicesCount: formattedTrustedDevices.filter(
        (d) => d.trustStatus === "active"
      ).length,
    };

    return res.status(200).json({
      user: {
        _id: user._id,
        email: user.email,
        name: user.name,
        phoneNumber: user.phoneNumber || "",
        themePreference: user.themePreference || "dark",
        themeSource: user.themeSource || "auto",
        trustedDeviceDurationDays: user.trustedDeviceDurationDays || 30,
        lastLoginAt: user.lastLoginAt,
        lastLoginIp: user.lastLoginIp,
        lastLoginCity: user.lastLoginCity,
        lastLoginState: user.lastLoginState,
        lastLoginCountry: user.lastLoginCountry,
      },
      currentSessionId,
      activeSessions,
      trustedDevices: formattedTrustedDevices,
      loginHistory: formattedHistory,
      securityStats,
    });
  } catch (error) {
    console.error("Get security overview error:", error);
    return res.status(500).json({ message: "Failed to load account security details" });
  }
};

export const updateSecuritySettings = async (req, res) => {
  try {
    const userId = req.auth.userId;
    const { phoneNumber, trustedDeviceDurationDays } = req.body;

    const user = await users.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (phoneNumber !== undefined) {
      const cleaned = String(phoneNumber || "").trim();
      if (cleaned && !/^\+?[0-9\s\-()]{7,20}$/.test(cleaned)) {
        return res.status(400).json({
          message: "Please enter a valid mobile number (e.g., +91 9876543210).",
        });
      }
      user.phoneNumber = cleaned || null;
    }

    if (trustedDeviceDurationDays !== undefined) {
      const days = Number(trustedDeviceDurationDays);
      if (Number.isNaN(days) || days < 1 || days > 365) {
        return res.status(400).json({
          message: "Trusted device duration must be between 1 and 365 days.",
        });
      }
      user.trustedDeviceDurationDays = Math.round(days);
    }

    await user.save();
    return res.status(200).json({
      success: true,
      result: user,
    });
  } catch (error) {
    console.error("Update security settings error:", error);
    return res.status(500).json({ message: "Failed to update security settings" });
  }
};

export const revokeTrustedDevice = async (req, res) => {
  try {
    const userId = req.auth.userId;
    const { deviceRecordId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(deviceRecordId)) {
      return res.status(400).json({ message: "Invalid trusted device ID" });
    }

    const updated = await TrustedDevice.findOneAndUpdate(
      { _id: deviceRecordId, userId },
      { $set: { revoked: true, revokedAt: new Date() } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ message: "Trusted device not found" });
    }

    return res.status(200).json({ success: true, trustedDevice: updated });
  } catch (error) {
    console.error("Revoke trusted device error:", error);
    return res.status(500).json({ message: "Failed to revoke trusted device" });
  }
};

export const revokeAllTrustedDevices = async (req, res) => {
  try {
    const userId = req.auth.userId;
    await TrustedDevice.updateMany(
      { userId, revoked: false },
      { $set: { revoked: true, revokedAt: new Date() } }
    );
    return res.status(200).json({ success: true });
  } catch (error) {
    console.error("Revoke all trusted devices error:", error);
    return res.status(500).json({ message: "Failed to revoke trusted devices" });
  }
};

export const revokeSession = async (req, res) => {
  try {
    const userId = req.auth.userId;
    const { sessionId } = req.params;

    const record = await LoginRecord.findOneAndUpdate(
      { userId, sessionId, sessionActive: true },
      {
        $set: {
          sessionActive: false,
          status: "revoked",
          revokedAt: new Date(),
        },
      },
      { new: true }
    );

    if (!record) {
      return res.status(404).json({ message: "Active session not found" });
    }

    return res.status(200).json({
      success: true,
      revokedCurrentSession: sessionId === req.auth.sessionId,
      record,
    });
  } catch (error) {
    console.error("Revoke session error:", error);
    return res.status(500).json({ message: "Failed to revoke session" });
  }
};

export const revokeOtherSessions = async (req, res) => {
  try {
    const userId = req.auth.userId;
    const currentSessionId = req.auth.sessionId;

    const result = await LoginRecord.updateMany(
      {
        userId,
        sessionActive: true,
        sessionId: { $ne: currentSessionId },
      },
      {
        $set: {
          sessionActive: false,
          status: "revoked",
          revokedAt: new Date(),
        },
      }
    );

    return res.status(200).json({
      success: true,
      revokedCount: result.modifiedCount || 0,
    });
  } catch (error) {
    console.error("Revoke other sessions error:", error);
    return res.status(500).json({ message: "Failed to revoke other sessions" });
  }
};
