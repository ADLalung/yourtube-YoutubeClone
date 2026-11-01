import express from "express";
import {
  getSubscriptionTier,
  listDownloads,
  processDownload,
  updateDownloadStatus,
  deleteDownload,
} from "../controllers/download.js";

const routes = express.Router();

routes.get("/tier/:userId", getSubscriptionTier);
routes.get("/list/:userId", listDownloads);
routes.put("/status/:downloadId", updateDownloadStatus);
routes.delete("/:downloadId", deleteDownload);
routes.post("/:videoId", processDownload);

export default routes;
