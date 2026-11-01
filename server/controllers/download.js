import User from "../Models/Auth.js";
import Subscription from "../Models/Subscription.js";
import DownloadLog from "../Models/Download.js";
import Video from "../Models/Video.js";
import fs from "fs";
import path from "path";

// Helper: parse browser and device info from user-agent
const parseUserAgent = (ua = "") => {
  let browser = "Unknown";
  let device = "Desktop";

  if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("OPR/") || ua.includes("Opera/")) browser = "Opera";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Safari/")) browser = "Safari";

  if (/Mobile|Android|iPhone|iPod/i.test(ua)) device = "Mobile";
  else if (/iPad|Tablet/i.test(ua)) device = "Tablet";
  else device = "Desktop";

  return { browser, device };
};

// Helper: Get user's active tier (handles subscription expiry)
const getEffectiveSubscription = async (user) => {
  let effectiveTier = user.subscriptionTier || "Free";

  // Check subscription expiry for paid tiers
  if (effectiveTier !== "Free" && user.subscriptionExpiresAt) {
    if (new Date() > new Date(user.subscriptionExpiresAt)) {
      // Subscription has expired - downgrade to Free
      effectiveTier = "Free";
      user.subscriptionTier = "Free";
      await user.save();
    }
  }

  const tier = await Subscription.findOne({ tierName: effectiveTier });
  return {
    tierName: effectiveTier,
    dailyLimit: tier ? tier.dailyLimit : 1,
    monthlyLimit: tier ? tier.monthlyLimit : 30,
    maxDevices: tier ? tier.maxDevices : 1,
    isExpired: user.subscriptionExpiresAt ? new Date() > new Date(user.subscriptionExpiresAt) : false,
  };
};

// GET /download/tier/:userId — get subscription tier and remaining quotas
export const getSubscriptionTier = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ message: "userId is required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const sub = await getEffectiveSubscription(user);

    // Daily quota
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayDownloads = await DownloadLog.countDocuments({
      userId,
      downloadedAt: { $gte: startOfDay },
      status: { $in: ["completed", "in_progress"] },
    });

    // Monthly quota
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const monthDownloads = await DownloadLog.countDocuments({
      userId,
      downloadedAt: { $gte: startOfMonth },
      status: { $in: ["completed", "in_progress"] },
    });

    const dailyRemaining = Math.max(0, sub.dailyLimit - todayDownloads);
    const monthlyRemaining = Math.max(0, sub.monthlyLimit - monthDownloads);

    return res.status(200).json({
      subscriptionTier: sub.tierName,
      dailyLimit: sub.dailyLimit,
      usedToday: todayDownloads,
      dailyRemaining,
      monthlyLimit: sub.monthlyLimit,
      usedThisMonth: monthDownloads,
      monthlyRemaining,
      maxDevices: sub.maxDevices,
      isExpired: sub.isExpired,
    });
  } catch (error) {
    console.error("Error in getSubscriptionTier:", error);
    return res.status(500).json({ error: "Something went wrong" });
  }
};

// GET /download/list/:userId — list all downloads with metadata & current quota
export const listDownloads = async (req, res) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ message: "userId is required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const logs = await DownloadLog.find({ userId }).sort({ downloadedAt: -1 }).lean();

    const videoIds = logs.map((log) => log.videoId).filter(Boolean);
    const videos = await Video.find({ _id: { $in: videoIds } }).lean();
    const videoMap = new Map(videos.map((video) => [String(video._id), video]));

    const sub = await getEffectiveSubscription(user);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayDownloads = await DownloadLog.countDocuments({
      userId,
      downloadedAt: { $gte: startOfDay },
      status: { $in: ["completed", "in_progress"] },
    });

    const result = logs
      .map((log) => ({
        ...log,
        videoid: videoMap.get(String(log.videoId)),
      }))
      .filter((entry) => entry.videoid);

    return res.status(200).json({
      downloads: result,
      quota: {
        subscriptionTier: sub.tierName,
        dailyLimit: sub.dailyLimit,
        usedToday: todayDownloads,
        remaining: Math.max(0, sub.dailyLimit - todayDownloads),
        monthlyLimit: sub.monthlyLimit,
        maxDevices: sub.maxDevices,
        isExpired: sub.isExpired,
      },
    });
  } catch (error) {
    console.error("Error in listDownloads:", error);
    return res.status(500).json({ error: "Failed to fetch downloads" });
  }
};

// POST /download/:videoId — process download with complete security verification
export const processDownload = async (req, res) => {
  const { videoId } = req.params;
  const { userId, deviceId: clientDeviceId } = req.body;

  const rawUA = req.get("user-agent") || "";
  const ipAddress = req.ip || req.connection?.remoteAddress || "unknown";
  const { browser, device } = parseUserAgent(rawUA);
  const deviceId = clientDeviceId || `${ipAddress}-${browser}-${device}`;

  if (!userId || !videoId) {
    return res.status(400).json({ message: "userId and videoId are required" });
  }

  try {
    // 1. User validation
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // 2. Video accessibility verification
    const video = await Video.findById(videoId);
    if (!video) {
      // Log failed attempt for audit
      await DownloadLog.create({
        userId,
        videoId,
        ipAddress,
        userAgent: rawUA,
        browser,
        deviceInfo: device,
        deviceId,
        subscriptionPlan: user.subscriptionTier || "Free",
        status: "failed",
        failureReason: "Video not found",
      });
      return res.status(404).json({ error: "Video not found or inaccessible" });
    }

    // Verify physical file accessibility on disk if local path
    if (video.filepath && !video.filepath.startsWith("http")) {
      const localFilePath = path.resolve(video.filepath);
      if (!fs.existsSync(localFilePath)) {
        console.warn(`File warning: Local file ${localFilePath} does not exist on disk`);
      }
    }

    // 3. Subscription & Expiry verification
    const sub = await getEffectiveSubscription(user);

    // 4. Device Registration & Limit enforcement
    let registeredList = user.registeredDevices || [];
    const existingDevice = registeredList.find((d) => d.deviceId === deviceId);

    if (existingDevice) {
      existingDevice.lastActive = new Date();
    } else {
      // If new device, verify device limit
      if (registeredList.length >= sub.maxDevices) {
        await DownloadLog.create({
          userId,
          videoId,
          ipAddress,
          userAgent: rawUA,
          browser,
          deviceInfo: device,
          deviceId,
          subscriptionPlan: sub.tierName,
          status: "failed",
          failureReason: `Device limit exceeded. Max registered devices for ${sub.tierName} plan is ${sub.maxDevices}.`,
        });

        return res.status(403).json({
          error: `Device limit reached. Your ${sub.tierName} plan allows a maximum of ${sub.maxDevices} device(s).`,
        });
      }

      registeredList.push({
        deviceId,
        deviceInfo: device,
        browser,
        registeredAt: new Date(),
        lastActive: new Date(),
      });
    }

    user.registeredDevices = registeredList;
    await user.save();

    // 5. Simultaneous downloads protection (across multiple devices or sessions)
    const activeDownload = await DownloadLog.findOne({
      userId,
      status: "in_progress",
      downloadedAt: { $gte: new Date(Date.now() - 2 * 60 * 1000) }, // within last 2 minutes
      deviceId: { $ne: deviceId }, // from another device
    });

    if (activeDownload) {
      await DownloadLog.create({
        userId,
        videoId,
        ipAddress,
        userAgent: rawUA,
        browser,
        deviceInfo: device,
        deviceId,
        subscriptionPlan: sub.tierName,
        status: "failed",
        failureReason: "Simultaneous download active on another device",
      });

      return res.status(429).json({
        error: "A download is already in progress on another registered device. Please wait until it completes.",
      });
    }

    // 6. Check duplicate download within defined window (same day)
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const alreadyDownloadedToday = await DownloadLog.findOne({
      userId,
      videoId,
      downloadedAt: { $gte: startOfDay },
      status: "completed",
    });

    const currentDayDownloads = await DownloadLog.countDocuments({
      userId,
      downloadedAt: { $gte: startOfDay },
      status: { $in: ["completed", "in_progress"] },
    });

    const fileDownloadUrl = `${process.env.BACKEND_URL || "http://localhost:5000"}/${video.filepath}`;

    if (alreadyDownloadedToday) {
      // Re-download allowed without charging daily quota
      return res.status(200).json({
        url: fileDownloadUrl,
        message: "Video already downloaded today. Quota not deducted.",
        alreadyDownloaded: true,
        quota: {
          subscriptionTier: sub.tierName,
          dailyLimit: sub.dailyLimit,
          usedToday: currentDayDownloads,
          remaining: Math.max(0, sub.dailyLimit - currentDayDownloads),
        },
      });
    }

    // 7. Check Daily Quota
    if (currentDayDownloads >= sub.dailyLimit) {
      await DownloadLog.create({
        userId,
        videoId,
        ipAddress,
        userAgent: rawUA,
        browser,
        deviceInfo: device,
        deviceId,
        subscriptionPlan: sub.tierName,
        status: "failed",
        failureReason: `Daily download limit of ${sub.dailyLimit} reached`,
      });

      return res.status(403).json({
        error: `Daily download limit reached for ${sub.tierName} plan (${sub.dailyLimit}/day). Upgrade your plan for higher limits!`,
        quota: {
          subscriptionTier: sub.tierName,
          dailyLimit: sub.dailyLimit,
          usedToday: currentDayDownloads,
          remaining: 0,
        },
      });
    }

    // 8. Check Monthly Quota
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const currentMonthDownloads = await DownloadLog.countDocuments({
      userId,
      downloadedAt: { $gte: startOfMonth },
      status: { $in: ["completed", "in_progress"] },
    });

    if (currentMonthDownloads >= sub.monthlyLimit) {
      await DownloadLog.create({
        userId,
        videoId,
        ipAddress,
        userAgent: rawUA,
        browser,
        deviceInfo: device,
        deviceId,
        subscriptionPlan: sub.tierName,
        status: "failed",
        failureReason: `Monthly download limit of ${sub.monthlyLimit} reached`,
      });

      return res.status(403).json({
        error: `Monthly download limit reached for ${sub.tierName} plan (${sub.monthlyLimit}/month).`,
      });
    }

    // 9. Create Complete Download Record (marked completed)
    const downloadRecord = await DownloadLog.create({
      userId,
      videoId,
      ipAddress,
      userAgent: rawUA,
      browser,
      deviceInfo: device,
      deviceId,
      subscriptionPlan: sub.tierName,
      fileSize: video.filesize || "0",
      status: "completed",
    });

    const newUsedCount = currentDayDownloads + 1;

    return res.status(200).json({
      url: fileDownloadUrl,
      message: "Download authorized successfully",
      downloadId: downloadRecord._id,
      quota: {
        subscriptionTier: sub.tierName,
        dailyLimit: sub.dailyLimit,
        usedToday: newUsedCount,
        remaining: Math.max(0, sub.dailyLimit - newUsedCount),
        monthlyLimit: sub.monthlyLimit,
        usedThisMonth: currentMonthDownloads + 1,
        monthlyRemaining: Math.max(0, sub.monthlyLimit - (currentMonthDownloads + 1)),
      },
    });
  } catch (error) {
    console.error("Error in processDownload:", error);

    // Record failed attempt
    try {
      await DownloadLog.create({
        userId,
        videoId,
        ipAddress,
        userAgent: rawUA,
        browser,
        deviceInfo: device,
        deviceId,
        status: "failed",
        failureReason: error.message || "Server error during download processing",
      });
    } catch (logErr) {
      console.error("Failed to log download failure:", logErr);
    }

    return res.status(500).json({ error: "Download authorization failed" });
  }
};

// PUT /download/status/:downloadId — update status (interrupted, completed, failed)
export const updateDownloadStatus = async (req, res) => {
  try {
    const { downloadId } = req.params;
    const { status, failureReason, userId } = req.body;

    if (!downloadId || !status) {
      return res.status(400).json({ message: "downloadId and status are required" });
    }

    const log = await DownloadLog.findById(downloadId);
    if (!log) {
      return res.status(404).json({ message: "Download log not found" });
    }

    if (userId && String(log.userId) !== String(userId)) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    log.status = status;
    if (failureReason) {
      log.failureReason = failureReason;
    }
    await log.save();

    return res.status(200).json({ message: "Status updated successfully", log });
  } catch (error) {
    console.error("Error in updateDownloadStatus:", error);
    return res.status(500).json({ error: "Failed to update download status" });
  }
};

// DELETE /download/:downloadId — remove a download record
export const deleteDownload = async (req, res) => {
  try {
    const { downloadId } = req.params;
    const { userId } = req.body;

    if (!downloadId || !userId) {
      return res.status(400).json({ message: "downloadId and userId are required" });
    }

    const log = await DownloadLog.findOne({ _id: downloadId, userId });
    if (!log) {
      return res.status(404).json({ message: "Download record not found" });
    }

    await DownloadLog.deleteOne({ _id: downloadId, userId });

    return res.status(200).json({ message: "Download record removed" });
  } catch (error) {
    console.error("Error in deleteDownload:", error);
    return res.status(500).json({ error: "Failed to delete download record" });
  }
};
