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
    lastQuotaResetDate: {
      type: Date,
      default: Date.now,
    },
    registeredDevices: [deviceSchema],
    description: { type: String },
    image: { type: String },
    joinedon: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("user", userSchema);
