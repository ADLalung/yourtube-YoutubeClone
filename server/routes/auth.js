import express from "express";
import {
  login,
  verifyOtp,
  resendOtp,
  getSession,
  logoutSession,
  updateThemePreference,
  updateProfile,
  getUserProfile,
} from "../controllers/auth.js";
import {
  getSecurityOverview,
  updateSecuritySettings,
  revokeTrustedDevice,
  revokeAllTrustedDevices,
  revokeSession,
  revokeOtherSessions,
} from "../controllers/security.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const routes = express.Router();

// Auth & OTP verification
routes.post("/login", login);
routes.post("/verify-otp", verifyOtp);
routes.post("/resend-otp", resendOtp);
routes.get("/session", requireAuth, getSession);
routes.post("/logout", requireAuth, logoutSession);

// Profile & Theme persistence
routes.get("/profile/:id", getUserProfile);
routes.patch("/update/:id", updateProfile);
routes.patch("/theme/:id", requireAuth, updateThemePreference);

// Account Security & Session Management
routes.get("/security/overview", requireAuth, getSecurityOverview);
routes.patch("/security/settings", requireAuth, updateSecuritySettings);
routes.delete("/security/trusted-devices", requireAuth, revokeAllTrustedDevices);
routes.delete("/security/trusted-devices/:deviceRecordId", requireAuth, revokeTrustedDevice);
routes.post("/security/sessions/revoke-other", requireAuth, revokeOtherSessions);
routes.post("/security/sessions/:sessionId/revoke", requireAuth, revokeSession);

export default routes;
