import mongoose from "mongoose";

const deviceSchema = mongoose.Schema({
  deviceId: { type: String, required: true },
  deviceInfo: { type: String, default: "Unknown Device" },
  browser: { type: String, default: "Unknown Browser" },
  registeredAt: { type: Date, default: Date.now },
  lastActive: { type: Date, default: Date.now },
});

const userSchema = mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true },
    name: { type: String },
    channelname: { type: String },
    subscriptionTier: {
      type: String,
      enum: ["Free", "Bronze", "Silver", "Gold"],
      default: "Free",
    },
    subscriptionExpiresAt: {
      type: Date,
      default: null, // null means never expires (for Free) or set when upgraded
    },
    subscriptionCycle: {
      type: String,
      enum: ["monthly", "quarterly", "yearly", "none"],
      default: "none",
    },
    subscriptionStatus: {
      type: String,
      enum: ["active", "cancelled", "expired", "free"],
      default: "free",
    },
    autoRenew: {
      type: Boolean,
      default: false,
    },
    lastPaymentId: {
      type: String,
      default: null,
    },
    lastInvoiceNumber: {
      type: String,
      default: null,
    },
    subscriptionStartedAt: {
      type: Date,
      default: null,
    },
    // Daily watch time tracking (in seconds)
    dailyWatchSeconds: {
      type: Number,
      default: 0,
    },
    lastWatchResetDate: {
      type: Date,
      default: Date.now,
    },
    lastQuotaResetDate: {
      type: Date,
      default: Date.now,
    },
    registeredDevices: [deviceSchema],
    role: {
      type: String,
      enum: ["user", "admin"],
      default: "user",
    },
    preferredLanguage: {
      type: String,
      default: "en",
    },
    phoneNumber: { type: String, default: null, trim: true },
    themePreference: {
      type: String,
      enum: ["light", "dark"],
      default: "dark",
    },
    themeSource: {
      type: String,
      enum: ["auto", "manual"],
      default: "auto",
    },
    themeUpdatedAt: { type: Date, default: null },
    trustedDeviceDurationDays: {
      type: Number,
      default: 30,
      min: 1,
      max: 365,
    },
    lastLoginAt: { type: Date, default: null },
    lastLoginIp: { type: String, default: null },
    lastLoginCity: { type: String, default: null },
    lastLoginState: { type: String, default: null },
    lastLoginCountry: { type: String, default: null },
    description: { type: String },
    image: { type: String },
    joinedon: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("user", userSchema);
