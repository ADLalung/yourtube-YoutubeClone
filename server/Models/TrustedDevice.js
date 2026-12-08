import mongoose from "mongoose";

const trustedDeviceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    deviceId: { type: String, required: true, index: true },
    deviceLabel: { type: String, default: "Trusted Browser" },
    browserName: { type: String, required: true },
    browserVersion: { type: String, default: "" },
    os: { type: String, required: true },
    osVersion: { type: String, default: "" },
    deviceType: {
      type: String,
      enum: ["Desktop", "Mobile", "Tablet", "Unknown"],
      default: "Desktop",
    },
    deviceModel: { type: String, default: "Unavailable" },
    ipAddress: { type: String, required: true },
    city: { type: String, default: "Unknown" },
    state: { type: String, default: "Unknown" },
    country: { type: String, default: "Unknown" },
    approximateLocation: { type: String, default: "Unknown" },
    trustDurationDays: { type: Number, required: true, default: 30 },
    trustedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: true },
    lastUsedAt: { type: Date, default: Date.now },
    revoked: { type: Boolean, default: false, index: true },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("TrustedDevice", trustedDeviceSchema);
