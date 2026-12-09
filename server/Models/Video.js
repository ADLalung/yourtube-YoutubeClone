import mongoose from "mongoose";

const videoSchema = mongoose.Schema(
  {
    videotitle: { type: String, required: true },
    filename: { type: String, required: true },
    filetype: { type: String, required: true },
    filepath: { type: String, required: true },
    filesize: { type: String, required: true },
    videochanel: { type: String, required: true },
    Like: { type: Number, default: 0 },
    views: { type: Number, default: 0 },
    uploader: { type: String },
    isPremium: { type: Boolean, default: false },
    minTier: {
      type: String,
      enum: ["Free", "Bronze", "Silver", "Gold"],
      default: "Free",
    },
    isCourse: { type: Boolean, default: false },
    courseTitle: { type: String, default: "" },
    previewDuration: { type: Number, default: 30 }, // In seconds
    thumbnail: { type: String, default: "" },
    resolutionsAvailable: {
      type: [String],
      default: ["360p", "480p", "720p", "1080p"],
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model("videofiles", videoSchema);
