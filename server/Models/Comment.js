import mongoose from "mongoose";

const editHistorySchema = new mongoose.Schema(
  {
    previousBody: { type: String, required: true },
    editedAt: { type: Date, default: Date.now },
    editedBy: { type: mongoose.Schema.Types.ObjectId, ref: "user" },
    version: { type: Number, required: true },
  },
  { _id: false }
);

const commentSchema = mongoose.Schema(
  {
    userid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    videoid: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "videofiles",
      required: true,
      index: true,
    },
    parentCommentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "comment",
      default: null,
      index: true,
    },
    replyToUsername: { type: String, default: null },
    commentbody: { type: String, required: true },
    usercommented: { type: String, required: true },
    userHandle: { type: String, default: "" },
    userImage: { type: String, default: "" },
    userLocation: { type: String, default: "Unknown" },
    originalLanguage: { type: String, default: "auto" },
    detectedLanguageName: { type: String, default: "Auto" },
    translations: {
      type: Map,
      of: String,
      default: {},
    },
    mentions: [{ type: String }],
    likes: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    dislikes: [{ type: mongoose.Schema.Types.ObjectId, ref: "user" }],
    likeCount: { type: Number, default: 0, index: true },
    dislikeCount: { type: Number, default: 0 },
    replyCount: { type: Number, default: 0 },
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
    editVersion: { type: Number, default: 1 },
    editHistory: [editHistorySchema],
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date, default: null },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    isFlagged: { type: Boolean, default: false, index: true },
    reportCount: { type: Number, default: 0 },
    moderationStatus: {
      type: String,
      enum: ["active", "flagged", "approved", "removed"],
      default: "active",
      index: true,
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      default: null,
    },
    moderatedAt: { type: Date, default: null },
    moderationNote: { type: String, default: null },
    commentedon: { type: Date, default: Date.now, required: true, index: true },
  },
  {
    timestamps: true,
  }
);

commentSchema.index({ videoid: 1, parentCommentId: 1, commentedon: -1 });

export default mongoose.model("comment", commentSchema);
