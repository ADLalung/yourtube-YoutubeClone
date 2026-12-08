import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema({
  tierName: {
    type: String,
    required: true,
    unique: true,
    enum: ["Free", "Bronze", "Silver", "Gold"],
  },
  tagline: {
    type: String,
    default: "",
  },
  pricing: {
    monthly: { type: Number, required: true, default: 0 },
    quarterly: { type: Number, required: true, default: 0 },
    yearly: { type: Number, required: true, default: 0 },
  },
  dailyLimit: {
    type: Number,
    required: true,
    min: 0,
  },
  monthlyLimit: {
    type: Number,
    required: true,
    default: 30,
    min: 0,
  },
  maxDevices: {
    type: Number,
    required: true,
    default: 1,
    min: 1,
  },
  maxQuality: {
    type: String,
    enum: ["360p", "480p", "720p", "1080p", "4K"],
    default: "480p",
  },
  maxQualityLabel: {
    type: String,
    default: "480p SD",
  },
  adFree: {
    type: Boolean,
    default: false,
  },
  unlimitedVideos: {
    type: Boolean,
    default: false,
  },
  offlineDownloads: {
    type: Boolean,
    default: false,
  },
  priorityAccess: {
    type: Boolean,
    default: false,
  },
  fasterStreaming: {
    type: Boolean,
    default: false,
  },
  exclusiveCourses: {
    type: Boolean,
    default: false,
  },
  dailyWatchLimitMinutes: {
    type: Number,
    default: 120, // 2 hours for free, 0 = unlimited for paid
  },
  features: [
    {
      name: { type: String, required: true },
      included: { type: Boolean, default: true },
      highlight: { type: Boolean, default: false },
    },
  ],
});

export default mongoose.model("subscription", subscriptionSchema);
