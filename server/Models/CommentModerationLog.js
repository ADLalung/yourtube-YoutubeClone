import mongoose from "mongoose";

const commentModerationLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
      index: true,
    },
    username: { type: String, default: "Unknown" },
    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      default: null,
      index: true,
    },
    commentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      default: null,
      index: true,
    },
    action: {
      type: String,
      enum: [
        "blocked_profanity",
        "blocked_spam",
        "blocked_duplicate",
        "blocked_special_chars",
        "blocked_malicious_link",
        "blocked_rate_limit",
        "captcha_required",
        "captcha_failed",
        "comment_reported",
        "admin_approved",
        "admin_removed",
        "comment_edited",
        "comment_deleted",
      ],
      required: true,
      index: true,
    },
    reason: { type: String, required: true },
    contentSnippet: { type: String, default: "" },
    ipAddress: { type: String, default: "" },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export default mongoose.model(
  "CommentModerationLog",
  commentModerationLogSchema
);
