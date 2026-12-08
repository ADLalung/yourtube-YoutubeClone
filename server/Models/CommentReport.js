import mongoose from "mongoose";

const commentReportSchema = new mongoose.Schema(
  {
    commentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      required: true,
      index: true,
    },
    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      required: true,
      index: true,
    },
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
    },
    reporterName: { type: String, default: "User" },
    reason: {
      type: String,
      enum: [
        "spam",
        "harassment",
        "offensive",
        "misinformation",
        "malicious_link",
        "other",
      ],
      required: true,
    },
    details: { type: String, default: "", maxlength: 500 },
    status: {
      type: String,
      enum: ["pending", "reviewed_kept", "reviewed_removed"],
      default: "pending",
      index: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, default: null },
  },
  { timestamps: true }
);

// Prevent duplicate reports from the same user for the same comment
commentReportSchema.index({ commentId: 1, reporterId: 1 }, { unique: true });

export default mongoose.model("CommentReport", commentReportSchema);
