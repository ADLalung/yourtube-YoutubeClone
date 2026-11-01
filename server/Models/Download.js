import mongoose from "mongoose";

const downloadLogSchema = mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "user",
    required: true,
    index: true,
  },
  videoId: {
    type: String,
    required: true,
    index: true,
  },
  downloadedAt: {
    type: Date,
    default: Date.now,
    index: true,
  },
  ipAddress: {
    type: String,
    required: true,
  },
  userAgent: {
    type: String,
    default: "",
  },
  browser: {
    type: String,
    default: "Unknown",
  },
  deviceInfo: {
    type: String,
    default: "Desktop",
  },
  deviceId: {
    type: String,
    default: "",
  },
  subscriptionPlan: {
    type: String,
    enum: ["Free", "Bronze", "Silver", "Gold"],
    default: "Free",
  },
  fileSize: {
    type: String,
    default: "0",
  },
  status: {
    type: String,
    enum: ["completed", "failed", "interrupted", "in_progress"],
    default: "completed",
    index: true,
  },
  failureReason: {
    type: String,
    default: "",
  },
});

downloadLogSchema.index({ userId: 1, downloadedAt: 1 });
downloadLogSchema.index({ userId: 1, videoId: 1, downloadedAt: 1 });
downloadLogSchema.index({ userId: 1, status: 1 });

export default mongoose.model("download", downloadLogSchema);
