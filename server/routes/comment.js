import express from "express";
import {
  getallComment,
  postcomment,
  deletecomment,
  editcomment,
  reactToComment,
  translateComment,
  reportComment,
  getCaptchaChallenge,
  getSupportedLanguages,
  searchMentionUsers,
  getModerationDashboard,
  reviewFlaggedComment,
} from "../controllers/comment.js";
import { requireAuth, optionalAuth } from "../middleware/authMiddleware.js";

const routes = express.Router();

// Static / utility comment routes (placed before /:videoId wildcard)
routes.get("/languages/list", getSupportedLanguages);
routes.get("/captcha/challenge", requireAuth, getCaptchaChallenge);
routes.get("/users/search", searchMentionUsers);
routes.get("/moderation/dashboard", requireAuth, getModerationDashboard);
routes.post("/moderation/:id/review", requireAuth, reviewFlaggedComment);

// Core CRUD & interactions
routes.post("/postcomment", requireAuth, postcomment);
routes.put("/editcomment/:id", requireAuth, editcomment);
routes.post("/editcomment/:id", requireAuth, editcomment);
routes.delete("/deletecomment/:id", requireAuth, deletecomment);
routes.post("/deletecomment/:id", requireAuth, deletecomment);
routes.post("/:id/react", requireAuth, reactToComment);
routes.post("/:id/translate", optionalAuth, translateComment);
routes.post("/:id/report", requireAuth, reportComment);

// Fetch comments for a video
routes.get("/:videoId", optionalAuth, getallComment);

export default routes;
