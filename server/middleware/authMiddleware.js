import jwt from "jsonwebtoken";
import LoginRecord from "../Models/LoginRecord.js";

const getJwtSecret = () =>
  process.env.JWT_SECRET || "yourtube-jwt-security-secret-key";

export const generateSessionToken = ({ userId, sessionId, email }) => {
  return jwt.sign(
    {
      userId: String(userId),
      sessionId,
      email,
    },
    getJwtSecret(),
    { expiresIn: "30d" }
  );
};

export const verifySessionToken = (token) => {
  return jwt.verify(token, getJwtSecret());
};

/**
 * Express middleware that validates JWT bearer token AND confirms the session
 * is still active in LoginRecord (not signed out or revoked).
 */
export const requireAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;

    if (!token) {
      return res.status(401).json({
        message: "Authentication required",
        code: "NO_TOKEN",
      });
    }

    let decoded;
    try {
      decoded = verifySessionToken(token);
    } catch (err) {
      return res.status(401).json({
        message: "Invalid or expired session token",
        code: "INVALID_TOKEN",
      });
    }

    const activeRecord = await LoginRecord.findOne({
      userId: decoded.userId,
      sessionId: decoded.sessionId,
      sessionActive: true,
      status: "success",
    });

    if (!activeRecord) {
      return res.status(401).json({
        message: "This session has been signed out or revoked.",
        code: "SESSION_REVOKED",
      });
    }

    // Update lastActivityAt asynchronously without blocking request
    LoginRecord.updateOne(
      { _id: activeRecord._id },
      { $set: { lastActivityAt: new Date() } }
    ).catch(() => {});

    req.auth = {
      userId: decoded.userId,
      sessionId: decoded.sessionId,
      email: decoded.email,
      loginRecordId: activeRecord._id,
    };

    next();
  } catch (error) {
    console.error("Auth middleware error:", error);
    return res.status(500).json({ message: "Authentication check failed" });
  }
};

export const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      req.auth = null;
      return next();
    }

    const decoded = verifySessionToken(token);
    const activeRecord = await LoginRecord.findOne({
      userId: decoded.userId,
      sessionId: decoded.sessionId,
      sessionActive: true,
      status: "success",
    }).lean();

    if (activeRecord) {
      req.auth = {
        userId: decoded.userId,
        sessionId: decoded.sessionId,
        email: decoded.email,
      };
    } else {
      req.auth = null;
    }
  } catch {
    req.auth = null;
  }
  return next();
};
