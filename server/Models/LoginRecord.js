import mongoose from "mongoose";

const otpFailureLogSchema = new mongoose.Schema(
  {
    attemptedAt: { type: Date, default: Date.now },
    reason: { type: String, default: "Invalid OTP code" },
  },
  { _id: false }
);

const loginRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    email: { type: String, required: true, lowercase: true },
    status: {
      type: String,
      enum: ["success", "otp_pending", "otp_failed", "blocked", "signed_out", "revoked"],
      default: "otp_pending",
      index: true,
    },
    authMethod: {
      type: String,
      enum: ["google", "email"],
      default: "google",
    },
    otpRequired: { type: Boolean, default: false },
    otpTriggerReasons: [{ type: String }],
    otpChannel: {
      type: String,
      enum: ["email", "sms", "none"],
      default: "none",
    },
    otpDestination: { type: String, default: null },
    otpVerified: { type: Boolean, default: false },
    otpVerifiedAt: { type: Date, default: null },
    otpFailedAttempts: { type: Number, default: 0 },
    otpFailureLogs: [otpFailureLogSchema],
    deviceId: { type: String, index: true },
    ipAddress: { type: String, default: "Unknown" },
    browserName: { type: String, default: "Unknown" },
    browserVersion: { type: String, default: "" },
    os: { type: String, default: "Unknown" },
    osVersion: { type: String, default: "" },
    deviceType: {
      type: String,
      enum: ["Desktop", "Mobile", "Tablet", "Unknown"],
      default: "Desktop",
    },
    deviceModel: { type: String, default: "Unavailable" },
    userAgent: { type: String, default: "" },
    city: { type: String, default: "Unknown" },
    state: { type: String, default: "Unknown" },
    country: { type: String, default: "Unknown" },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    approximateLocation: { type: String, default: "Unknown" },
    themeApplied: {
      type: String,
      enum: ["light", "dark"],
      default: "dark",
    },
    sessionId: { type: String, index: true, default: null },
    sessionActive: { type: Boolean, default: false, index: true },
    revokedAt: { type: Date, default: null },
    trustedDeviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrustedDevice",
      default: null,
    },
    loginTimestamp: { type: Date, default: Date.now, index: true },
    lastActivityAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("LoginRecord", loginRecordSchema);
