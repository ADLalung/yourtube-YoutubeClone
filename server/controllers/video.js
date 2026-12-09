import fs from "fs";
import path from "path";
import video from "../Models/Video.js";
import like from "../Models/Like.js";
import watchlater from "../Models/Watchlater.js";
import history from "../Models/History.js";

export const uploadvideo = async (req, res) => {
  if (req.file === undefined) {
    return res
      .status(404)
      .json({ message: "plz upload a mp4 video file only" });
  } else {
    try {
      const isPremium = req.body.isPremium === "true" || req.body.isPremium === true;
      const file = new video({
        videotitle: req.body.videotitle,
        filename: req.file.originalname,
        filepath: req.file.path.replace(/\\/g, "/"),
        filetype: req.file.mimetype,
        filesize: req.file.size,
        videochanel: req.body.videochanel,
        uploader: req.body.uploader,
        isPremium,
        minTier: req.body.minTier || (isPremium ? "Bronze" : "Free"),
        category: req.body.category || "All",
        isCourse: req.body.isCourse === "true" || req.body.isCourse === true,
        courseTitle: req.body.courseTitle || "",
        previewDuration: Number(req.body.previewDuration) || 30,
        thumbnail: req.body.thumbnail || "",
      });
      await file.save();
      return res.status(201).json("file uploaded successfully");
    } catch (error) {
      console.error(" error:", error);
      return res.status(500).json({ message: "Something went wrong" });
    }
  }
};

export const getallvideo = async (req, res) => {
  try {
    const files = await video.find().sort({ createdAt: -1 });
    return res.status(200).send(files);
  } catch (error) {
    console.error(" error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};

export const deletevideo = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.body?.userId || req.query?.userId;

    const existing = await video.findById(id);
    if (!existing) {
      return res.status(404).json({ message: "Video not found" });
    }

    if (existing.uploader && userId && String(existing.uploader) !== String(userId)) {
      return res.status(403).json({ message: "You are not authorized to delete this video" });
    }

    await video.findByIdAndDelete(id);
    await Promise.all([
      like.deleteMany({ videoid: id }),
      watchlater.deleteMany({ videoid: id }),
      history.deleteMany({ videoid: id }),
    ]);

    if (existing.filepath) {
      const resolvedPath = path.resolve(existing.filepath);
      if (fs.existsSync(resolvedPath)) {
        fs.unlink(resolvedPath, (err) => {
          if (err) console.warn("Could not remove video file from disk:", err.message);
        });
      }
    }

    return res.status(200).json({ message: "Video deleted successfully", id });
  } catch (error) {
    console.error("Delete video error:", error);
    return res.status(500).json({ message: "Something went wrong" });
  }
};
