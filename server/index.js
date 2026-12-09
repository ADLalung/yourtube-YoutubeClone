import express from 'express';
import http from 'http';
import cors from 'cors';
import dotenv from 'dotenv';
import bodyParser from 'body-parser';
import mongoose from 'mongoose';
import path from "path";
import { initMeetingSocket } from './socket/meetingSocket.js';

import userroutes from './routes/auth.js';
import videoroutes from './routes/video.js';
import likeroutes from './routes/like.js';
import watchlaterroutes from './routes/watchlater.js';
import historyroutes from './routes/history.js';
import commentroutes from './routes/comment.js';
import downloadroutes from './routes/download.js';
import subscriptionroutes from './routes/subscription.js';
import User from './Models/Auth.js';
import { ensurePlansInDb } from './controllers/subscription.js';

dotenv.config();
const app = express();
const httpServer = http.createServer(app);
initMeetingSocket(httpServer);

app.set("trust proxy", true);
app.use(cors());
app.use(express.json({ limit: "30mb" }));
app.use(express.urlencoded({ limit: "30mb", extended: true }));
app.use("/uploads", express.static(path.join("uploads")));

app.get("/", (req, res) => {
  res.send("YourTube backend API is running with Razorpay & Subscription features enabled");
});

app.get("/health", (req, res) => {
  res.status(200).json({
    ok: true,
    dbConnected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
  });
});

app.use(bodyParser.json());
app.use("/user", userroutes);
app.use("/video", videoroutes);
app.use("/like", likeroutes);
app.use("/watch", watchlaterroutes);
app.use("/history", historyroutes);
app.use("/comment", commentroutes);
app.use("/download", downloadroutes);
app.use("/downloads", downloadroutes);
app.use("/subscription", subscriptionroutes);

// Automated Subscription Lifecycle Management:
// Checks for expired subscriptions and downgrades them to Free while preserving all watch history and data
const runSubscriptionLifecycleCheck = async () => {
  try {
    const now = new Date();
    const expiredCount = await User.countDocuments({
      subscriptionTier: { $ne: "Free" },
      subscriptionExpiresAt: { $lt: now },
    });

    if (expiredCount > 0) {
      console.log(`[Lifecycle Manager] Found ${expiredCount} expired subscriptions. Performing automatic downgrade to Free...`);
      await User.updateMany(
        {
          subscriptionTier: { $ne: "Free" },
          subscriptionExpiresAt: { $lt: now },
        },
        {
          $set: {
            subscriptionTier: "Free",
            subscriptionStatus: "expired",
            autoRenew: false,
          },
        }
      );
      console.log(`[Lifecycle Manager] Successfully downgraded ${expiredCount} expired subscriptions to Free (user history preserved).`);
    }
  } catch (err) {
    console.error("[Lifecycle Manager] Error executing subscription lifecycle job:", err.message);
  }
};

const PORT = process.env.PORT || 5000;
const DBURL = process.env.DB_URL;

console.log("Attempting to connect to MongoDB:", DBURL ? "✓ DB_URL found" : "✗ DB_URL missing");

if (DBURL) {
  mongoose
    .connect(DBURL, {
      serverSelectionTimeoutMS: 30000,
      socketTimeoutMS: 30000,
      connectTimeoutMS: 30000,
    })
    .then(async () => {
      console.log("✓ MongoDB connected successfully");
      await ensurePlansInDb();
      console.log("✓ Subscription tiers & pricing matrix ensured in database");

      // Run lifecycle check at startup, then every hour
      await runSubscriptionLifecycleCheck();
      setInterval(runSubscriptionLifecycleCheck, 60 * 60 * 1000);

      httpServer.listen(PORT, "0.0.0.0", () => {
        console.log(`✓ Server running on port ${PORT} (HTTP + Socket.IO)`);
      });
    })
    .catch((error) => {
      console.error("✗ MongoDB connection error:", error.message);
      console.error("Full error:", error);
      process.exit(1);
    });
} else {
  // If DB_URL is not set, still start express for local testing / mock routes if desired
  console.warn("⚠️ Warning: DB_URL is not provided. Waiting for environment variables.");
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`✓ Server listening on port ${PORT} (Database pending connection)`);
  });
}
