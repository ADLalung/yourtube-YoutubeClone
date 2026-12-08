import User from "../Models/Auth.js";
import Subscription from "../Models/Subscription.js";
import PaymentTransaction from "../Models/PaymentTransaction.js";
import Video from "../Models/Video.js";
import DownloadLog from "../Models/Download.js";
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  generateInvoiceNumber,
  calculateExpiryDate,
} from "../services/razorpayService.js";
import { sendSubscriptionConfirmationEmail, generateInvoiceHtml } from "../services/emailService.js";

// Plan feature and pricing definition defaults
export const DEFAULT_PLANS = [
  {
    tierName: "Free",
    tagline: "Essential streaming for casual viewers",
    pricing: { monthly: 0, quarterly: 0, yearly: 0 },
    dailyLimit: 1,
    monthlyLimit: 30,
    maxDevices: 1,
    maxQuality: "480p",
    maxQualityLabel: "480p SD",
    adFree: false,
    unlimitedVideos: false,
    offlineDownloads: true,
    priorityAccess: false,
    fasterStreaming: false,
    exclusiveCourses: false,
    dailyWatchLimitMinutes: 120,
    features: [
      { name: "Standard video streaming (up to 480p SD)", included: true, highlight: false },
      { name: "1 offline download per day (30/month)", included: true, highlight: false },
      { name: "1 registered device only", included: true, highlight: false },
      { name: "Ad-supported playback", included: true, highlight: false },
      { name: "Standard community support", included: true, highlight: false },
      { name: "Limited 30-sec preview on premium courses", included: true, highlight: false },
      { name: "Exclusive premium courses & masterclasses", included: false, highlight: false },
      { name: "Priority CDN streaming speeds", included: false, highlight: false },
    ],
  },
  {
    tierName: "Bronze",
    tagline: "Enhanced streaming with HD quality and higher limits",
    pricing: { monthly: 199, quarterly: 499, yearly: 1799 },
    dailyLimit: 10,
    monthlyLimit: 300,
    maxDevices: 2,
    maxQuality: "720p",
    maxQualityLabel: "720p HD",
    adFree: true,
    unlimitedVideos: true,
    offlineDownloads: true,
    priorityAccess: true,
    fasterStreaming: true,
    exclusiveCourses: false,
    dailyWatchLimitMinutes: 0,
    features: [
      { name: "Unlimited standard & priority video streaming", included: true, highlight: true },
      { name: "720p High Definition (HD) playback", included: true, highlight: false },
      { name: "10 offline downloads per day (300/month)", included: true, highlight: true },
      { name: "2 simultaneously registered devices", included: true, highlight: false },
      { name: "100% Ad-Free uninterrupted viewing", included: true, highlight: true },
      { name: "Enhanced streaming buffer speeds", included: true, highlight: false },
      { name: "Standard email customer support", included: true, highlight: false },
      { name: "Exclusive premium courses", included: false, highlight: false },
    ],
  },
  {
    tierName: "Silver",
    tagline: "Full HD entertainment with extended device access",
    pricing: { monthly: 399, quarterly: 999, yearly: 3599 },
    dailyLimit: 30,
    monthlyLimit: 900,
    maxDevices: 5,
    maxQuality: "1080p",
    maxQualityLabel: "1080p Full HD",
    adFree: true,
    unlimitedVideos: true,
    offlineDownloads: true,
    priorityAccess: true,
    fasterStreaming: true,
    exclusiveCourses: true,
    dailyWatchLimitMinutes: 0,
    features: [
      { name: "Unlimited video access across all channels", included: true, highlight: true },
      { name: "1080p Full HD crystal-clear playback", included: true, highlight: true },
      { name: "30 offline downloads per day (900/month)", included: true, highlight: false },
      { name: "5 registered devices for family sharing", included: true, highlight: true },
      { name: "100% Ad-Free viewing across all devices", included: true, highlight: false },
      { name: "Access to exclusive premium courses", included: true, highlight: true },
      { name: "Ultra-fast streaming cache servers", included: true, highlight: false },
      { name: "Priority customer support response within 12h", included: true, highlight: false },
    ],
  },
  {
    tierName: "Gold",
    tagline: "The ultimate VIP experience with 4K UHD & masterclasses",
    pricing: { monthly: 799, quarterly: 1999, yearly: 6999 },
    dailyLimit: 999,
    monthlyLimit: 30000,
    maxDevices: 10,
    maxQuality: "4K",
    maxQualityLabel: "4K Ultra HD",
    adFree: true,
    unlimitedVideos: true,
    offlineDownloads: true,
    priorityAccess: true,
    fasterStreaming: true,
    exclusiveCourses: true,
    dailyWatchLimitMinutes: 0,
    features: [
      { name: "Unlimited streaming & early access premieres", included: true, highlight: true },
      { name: "Stunning 4K Ultra HD & HDR resolution", included: true, highlight: true },
      { name: "Unlimited offline downloads (999/day)", included: true, highlight: true },
      { name: "10 registered devices supported simultaneously", included: true, highlight: true },
      { name: "100% Ad-Free VIP experience", included: true, highlight: false },
      { name: "Full library of exclusive premium courses & masterclasses", included: true, highlight: true },
      { name: "Dedicated VIP high-bandwidth CDN pipeline", included: true, highlight: true },
      { name: "24/7 Priority VIP helpline and direct live chat", included: true, highlight: true },
    ],
  },
];

// Helper: Seed or update default subscription plans
export const ensurePlansInDb = async () => {
  for (const plan of DEFAULT_PLANS) {
    await Subscription.findOneAndUpdate(
      { tierName: plan.tierName },
      { $set: plan },
      { upsert: true, new: true }
    );
  }
};

// Lifecycle Helper: Check and downgrade expired users
export const checkAndDowngradeUser = async (user) => {
  if (!user) return user;

  if (user.subscriptionTier !== "Free" && user.subscriptionExpiresAt) {
    if (new Date() > new Date(user.subscriptionExpiresAt)) {
      console.log(`[Lifecycle] Downgrading expired subscription for user ${user.email} from ${user.subscriptionTier} to Free.`);
      user.subscriptionTier = "Free";
      user.subscriptionStatus = "expired";
      user.autoRenew = false;
      await user.save();
    }
  }
  return user;
};

// GET /subscription/plans — Retrieve all subscription plans with pricing & matrix
export const getSubscriptionPlans = async (req, res) => {
  try {
    let plans = await Subscription.find().sort({ "pricing.monthly": 1 });
    if (!plans || plans.length === 0) {
      await ensurePlansInDb();
      plans = await Subscription.find().sort({ "pricing.monthly": 1 });
    }

    return res.status(200).json({
      success: true,
      plans,
      policies: {
        renewalPolicy: "Subscriptions can be renewed at any time. When renewed before the active period ends, new days are stacked on top of your existing expiry date. Cancelled subscriptions retain full benefits until the expiry date.",
        upgradeEligibility: "You can upgrade your plan at any time. Instant activation applies immediately upon payment confirmation.",
        cancellationPolicy: "Cancel anytime with zero cancellation fees. Your data, videos, and watch history are permanently preserved upon downgrade.",
      },
    });
  } catch (error) {
    console.error("Error in getSubscriptionPlans:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch subscription plans" });
  }
};

// GET /subscription/status/:userId — Current user status, remaining validity, quotas
export const getUserSubscriptionStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }

    let user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // Lifecycle check: auto-downgrade if expired
    user = await checkAndDowngradeUser(user);

    const currentTierName = user.subscriptionTier || "Free";
    const currentPlanConfig = await Subscription.findOne({ tierName: currentTierName });

    // Calculate remaining validity
    let remainingDays = 0;
    let remainingHours = 0;
    let isExpiringSoon = false;

    if (user.subscriptionExpiresAt) {
      const diffMs = new Date(user.subscriptionExpiresAt) - new Date();
      if (diffMs > 0) {
        remainingDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        remainingHours = Math.floor((diffMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        isExpiringSoon = remainingDays <= 3;
      }
    }

    // Quota metrics
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayDownloads = await DownloadLog.countDocuments({
      userId,
      downloadedAt: { $gte: startOfDay },
      status: { $in: ["completed", "in_progress"] },
    });

    const dailyLimit = currentPlanConfig ? currentPlanConfig.dailyLimit : 1;
    const maxDevices = currentPlanConfig ? currentPlanConfig.maxDevices : 1;

    // Latest transaction
    const latestTransaction = await PaymentTransaction.findOne({
      userId,
      paymentStatus: "completed",
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      subscription: {
        tier: currentTierName,
        status: user.subscriptionStatus || (currentTierName === "Free" ? "free" : "active"),
        cycle: user.subscriptionCycle || "none",
        expiresAt: user.subscriptionExpiresAt,
        startedAt: user.subscriptionStartedAt,
        autoRenew: Boolean(user.autoRenew),
        remainingDays,
        remainingHours,
        isExpiringSoon,
        maxQuality: currentPlanConfig?.maxQuality || "480p",
        maxQualityLabel: currentPlanConfig?.maxQualityLabel || "480p SD",
        adFree: currentPlanConfig?.adFree || false,
        exclusiveCourses: currentPlanConfig?.exclusiveCourses || false,
        fasterStreaming: currentPlanConfig?.fasterStreaming || false,
        unlimitedVideos: currentPlanConfig?.unlimitedVideos || false,
        dailyDownloadLimit: dailyLimit,
        usedDownloadsToday: todayDownloads,
        remainingDownloadsToday: Math.max(0, dailyLimit - todayDownloads),
        registeredDevicesCount: (user.registeredDevices || []).length,
        maxDevicesAllowed: maxDevices,
        lastInvoiceNumber: user.lastInvoiceNumber || latestTransaction?.invoiceNumber || null,
        lastPaymentId: user.lastPaymentId || latestTransaction?.paymentId || null,
      },
    });
  } catch (error) {
    console.error("Error in getUserSubscriptionStatus:", error);
    return res.status(500).json({ success: false, message: "Failed to retrieve subscription status" });
  }
};

// POST /subscription/create-order — Initializes Razorpay Order for Test Mode
export const createOrder = async (req, res) => {
  try {
    const { userId, plan, billingCycle = "monthly" } = req.body;

    if (!userId || !plan) {
      return res.status(400).json({ success: false, message: "userId and plan are required" });
    }

    if (plan === "Free") {
      return res.status(400).json({ success: false, message: "Free plan does not require payment" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const planConfig = await Subscription.findOne({ tierName: plan });
    if (!planConfig) {
      return res.status(404).json({ success: false, message: `Plan ${plan} not found` });
    }

    const price = planConfig.pricing?.[billingCycle];
    if (price === undefined || price <= 0) {
      return res.status(400).json({ success: false, message: `Invalid price for ${plan} with ${billingCycle} cycle` });
    }

    // Generate unique invoice number
    const invoiceNumber = generateInvoiceNumber();

    // Call Razorpay Order Service (with fallback test order generation)
    const orderData = await createRazorpayOrder({
      amount: price,
      currency: "INR",
      receipt: invoiceNumber,
      notes: {
        userId: String(user._id),
        userEmail: user.email,
        plan,
        billingCycle,
        invoiceNumber,
      },
    });

    const expiryDate = calculateExpiryDate(user.subscriptionExpiresAt, billingCycle);

    // Calculate invoice breakdown (inclusive 18% GST)
    const subtotal = Number((price / 1.18).toFixed(2));
    const taxAmount = Number((price - subtotal).toFixed(2));

    // Save pending transaction record to database
    const transaction = await PaymentTransaction.create({
      userId: user._id,
      userEmail: user.email,
      userName: user.name || "Subscriber",
      plan,
      billingCycle,
      amount: price,
      currency: "INR",
      orderId: orderData.orderId,
      invoiceNumber,
      paymentStatus: "created",
      paymentMethod: orderData.isSimulated ? "Razorpay Test Sandbox" : "Razorpay Payment Gateway",
      subscriptionStartDate: new Date(),
      expiryDate,
      autoRenew: true,
      invoiceDetails: {
        subtotal,
        taxRate: 18,
        taxAmount,
        totalAmount: price,
        features: (planConfig.features || []).filter((f) => f.included).map((f) => f.name),
        billingAddress: "Digital Online Subscription (India)",
        items: [
          {
            description: `YourTube ${plan} Plan Subscription (${billingCycle})`,
            amount: subtotal,
            tax: taxAmount,
          },
        ],
      },
    });

    return res.status(200).json({
      success: true,
      orderId: orderData.orderId,
      amount: orderData.amount, // in paise
      amountInRupees: price,
      currency: orderData.currency,
      keyId: orderData.keyId,
      isSimulated: orderData.isSimulated,
      invoiceNumber,
      transactionId: transaction._id,
      plan,
      billingCycle,
    });
  } catch (error) {
    console.error("Error in createOrder:", error);
    return res.status(500).json({ success: false, message: "Failed to initiate payment order" });
  }
};

// POST /subscription/verify-payment — Cryptographic verification and instant activation
export const verifyPayment = async (req, res) => {
  try {
    const { userId, orderId, paymentId, signature, isSimulated = false } = req.body;

    if (!userId || !orderId || !paymentId) {
      return res.status(400).json({
        success: false,
        message: "userId, orderId, and paymentId are required for payment verification",
      });
    }

    // 1. Idempotency Check: Prevent duplicate payment processing
    const duplicateCheck = await PaymentTransaction.findOne({
      paymentId,
      paymentStatus: "completed",
    });

    if (duplicateCheck) {
      return res.status(200).json({
        success: true,
        message: "Payment already verified and processed.",
        alreadyProcessed: true,
        invoiceNumber: duplicateCheck.invoiceNumber,
        transaction: duplicateCheck,
      });
    }

    // 2. Cryptographic signature check
    const isValid = verifyRazorpaySignature({
      orderId,
      paymentId,
      signature,
      isSimulated,
    });

    if (!isValid) {
      // Record failed transaction attempt
      await PaymentTransaction.findOneAndUpdate(
        { orderId },
        {
          $set: {
            paymentStatus: "failed",
            paymentId,
            failureReason: "Cryptographic signature mismatch / Tampered transaction",
          },
        }
      );

      return res.status(400).json({
        success: false,
        message: "Payment verification failed. Invalid transaction signature.",
      });
    }

    // 3. Find matching transaction
    let transaction = await PaymentTransaction.findOne({ orderId });
    if (!transaction) {
      return res.status(404).json({ success: false, message: "Transaction record not found for order" });
    }

    // 4. Find user
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    // 5. Calculate new subscription validity
    const newExpiryDate = calculateExpiryDate(user.subscriptionExpiresAt, transaction.billingCycle);

    // 6. Update transaction to completed
    transaction.paymentId = paymentId;
    transaction.signature = signature;
    transaction.paymentStatus = "completed";
    transaction.subscriptionStartDate = new Date();
    transaction.expiryDate = newExpiryDate;
    await transaction.save();

    // 7. Activate premium features on User model
    user.subscriptionTier = transaction.plan;
    user.subscriptionExpiresAt = newExpiryDate;
    user.subscriptionCycle = transaction.billingCycle;
    user.subscriptionStatus = "active";
    user.subscriptionStartedAt = new Date();
    user.lastPaymentId = paymentId;
    user.lastInvoiceNumber = transaction.invoiceNumber;
    user.autoRenew = true;
    await user.save();

    // 8. Immediate Confirmation Email with Invoice
    const emailResult = await sendSubscriptionConfirmationEmail({
      userEmail: user.email,
      userName: user.name || "Subscriber",
      plan: transaction.plan,
      billingCycle: transaction.billingCycle,
      amount: transaction.amount,
      currency: transaction.currency,
      orderId: transaction.orderId,
      paymentId: transaction.paymentId,
      invoiceNumber: transaction.invoiceNumber,
      startDate: transaction.subscriptionStartDate,
      expiryDate: newExpiryDate,
      features: transaction.invoiceDetails?.features || [],
    });

    if (emailResult.success) {
      transaction.emailSent = true;
      await transaction.save();
    }

    return res.status(200).json({
      success: true,
      message: `Congratulations! Your subscription has been upgraded to ${transaction.plan} Plan.`,
      user: {
        _id: user._id,
        email: user.email,
        name: user.name,
        subscriptionTier: user.subscriptionTier,
        subscriptionExpiresAt: user.subscriptionExpiresAt,
        subscriptionStatus: user.subscriptionStatus,
        subscriptionCycle: user.subscriptionCycle,
      },
      transaction: {
        invoiceNumber: transaction.invoiceNumber,
        paymentId: transaction.paymentId,
        orderId: transaction.orderId,
        amount: transaction.amount,
        plan: transaction.plan,
        billingCycle: transaction.billingCycle,
        expiryDate: newExpiryDate,
        emailSent: transaction.emailSent,
        previewUrl: emailResult.previewUrl,
      },
    });
  } catch (error) {
    console.error("Error in verifyPayment:", error);
    return res.status(500).json({ success: false, message: "Payment verification error" });
  }
};

// POST /subscription/payment-failed — Records failed transactions
export const handlePaymentFailed = async (req, res) => {
  try {
    const { userId, orderId, paymentId, failureReason = "Payment failed or declined by issuing bank" } = req.body;

    if (orderId) {
      await PaymentTransaction.findOneAndUpdate(
        { orderId },
        {
          $set: {
            paymentStatus: "failed",
            paymentId: paymentId || `pay_failed_${Date.now()}`,
            failureReason,
          },
        }
      );
    }

    return res.status(200).json({
      success: true,
      message: "Failed transaction recorded for audit.",
      recoveryTip: "Please verify card/UPI details or choose another test payment method.",
    });
  } catch (error) {
    console.error("Error in handlePaymentFailed:", error);
    return res.status(500).json({ success: false, message: "Error processing payment failure log" });
  }
};

// POST /subscription/payment-cancelled — Records user-cancelled checkout
export const handlePaymentCancelled = async (req, res) => {
  try {
    const { orderId, reason = "Payment modal closed by user" } = req.body;

    if (orderId) {
      await PaymentTransaction.findOneAndUpdate(
        { orderId },
        {
          $set: {
            paymentStatus: "cancelled",
            failureReason: reason,
          },
        }
      );
    }

    return res.status(200).json({ success: true, message: "Checkout cancelled by user" });
  } catch (error) {
    console.error("Error in handlePaymentCancelled:", error);
    return res.status(500).json({ success: false, message: "Error handling payment cancellation" });
  }
};

// GET /subscription/billing-history/:userId — Billing history with invoices
export const getBillingHistory = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }

    const transactions = await PaymentTransaction.find({ userId })
      .sort({ createdAt: -1 })
      .lean();

    return res.status(200).json({
      success: true,
      history: transactions,
    });
  } catch (error) {
    console.error("Error in getBillingHistory:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch billing history" });
  }
};

// GET /subscription/invoice/:transactionId — Fetch printable invoice HTML or data
export const getInvoice = async (req, res) => {
  try {
    const { transactionId } = req.params;
    const format = req.query.format || "json";

    const transaction = await PaymentTransaction.findById(transactionId);
    if (!transaction) {
      return res.status(404).json({ success: false, message: "Invoice not found" });
    }

    if (format === "html") {
      const html = generateInvoiceHtml({
        userName: transaction.userName,
        userEmail: transaction.userEmail,
        plan: transaction.plan,
        billingCycle: transaction.billingCycle,
        amount: transaction.amount,
        currency: transaction.currency,
        orderId: transaction.orderId,
        paymentId: transaction.paymentId,
        invoiceNumber: transaction.invoiceNumber,
        startDate: transaction.subscriptionStartDate,
        expiryDate: transaction.expiryDate,
        features: transaction.invoiceDetails?.features || [],
      });
      res.setHeader("Content-Type", "text/html");
      return res.send(html);
    }

    return res.status(200).json({ success: true, transaction });
  } catch (error) {
    console.error("Error in getInvoice:", error);
    return res.status(500).json({ success: false, message: "Failed to generate invoice" });
  }
};

// POST /subscription/cancel — Cancel active subscription (preserves perks until expiry)
export const cancelSubscription = async (req, res) => {
  try {
    const { userId, reason } = req.body;
    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    user.autoRenew = false;
    user.subscriptionStatus = "cancelled";
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Subscription auto-renewal has been cancelled. Your premium benefits remain fully active until your expiry date.",
      expiresAt: user.subscriptionExpiresAt,
      subscriptionTier: user.subscriptionTier,
    });
  } catch (error) {
    console.error("Error in cancelSubscription:", error);
    return res.status(500).json({ success: false, message: "Failed to cancel subscription" });
  }
};

// POST /subscription/downgrade — Immediate or scheduled downgrade
export const downgradeSubscription = async (req, res) => {
  try {
    const { userId, targetTier = "Free", immediate = false } = req.body;
    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    if (immediate || targetTier === "Free") {
      user.subscriptionTier = targetTier;
      user.subscriptionStatus = targetTier === "Free" ? "free" : "active";
      user.autoRenew = false;
      user.subscriptionExpiresAt = null;
      await user.save();

      return res.status(200).json({
        success: true,
        message: `Subscription successfully downgraded to ${targetTier}. All your watch history and uploads have been fully preserved.`,
        subscriptionTier: user.subscriptionTier,
      });
    }

    // Scheduled downgrade at end of billing cycle
    user.autoRenew = false;
    await user.save();

    return res.status(200).json({
      success: true,
      message: `Your downgrade to ${targetTier} will take effect at the end of your billing cycle on ${user.subscriptionExpiresAt}.`,
      subscriptionTier: user.subscriptionTier,
      expiresAt: user.subscriptionExpiresAt,
    });
  } catch (error) {
    console.error("Error in downgradeSubscription:", error);
    return res.status(500).json({ success: false, message: "Failed to downgrade subscription" });
  }
};

// POST /subscription/toggle-auto-renew — Toggle auto-renewal flag
export const toggleAutoRenew = async (req, res) => {
  try {
    const { userId } = req.body;
    if (!userId) {
      return res.status(400).json({ success: false, message: "userId is required" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    user.autoRenew = !user.autoRenew;
    await user.save();

    return res.status(200).json({
      success: true,
      autoRenew: user.autoRenew,
      message: `Auto-renewal has been ${user.autoRenew ? "enabled" : "disabled"}.`,
    });
  } catch (error) {
    console.error("Error in toggleAutoRenew:", error);
    return res.status(500).json({ success: false, message: "Failed to toggle auto renewal" });
  }
};

// POST /subscription/check-access — Gatekeeper for video playback access & resolution caps
export const checkVideoAccess = async (req, res) => {
  try {
    const { videoId } = req.params;
    const { userId } = req.body;

    const video = await Video.findById(videoId);
    if (!video) {
      return res.status(404).json({ success: false, message: "Video not found" });
    }

    let userTier = "Free";
    let isExpired = false;

    if (userId) {
      let user = await User.findById(userId);
      if (user) {
        user = await checkAndDowngradeUser(user);
        userTier = user.subscriptionTier || "Free";
        isExpired = user.subscriptionStatus === "expired";
      }
    }

    const tierHierarchy = { Free: 0, Bronze: 1, Silver: 2, Gold: 3 };
    const requiredMinTier = video.minTier || (video.isPremium ? "Bronze" : "Free");

    const userLevel = tierHierarchy[userTier] || 0;
    const requiredLevel = tierHierarchy[requiredMinTier] || 0;

    // Determine max streaming quality for this tier
    const qualityMap = {
      Free: "480p",
      Bronze: "720p",
      Silver: "1080p",
      Gold: "4K",
    };

    const hasFullAccess = !video.isPremium || userLevel >= requiredLevel;

    return res.status(200).json({
      success: true,
      userTier,
      isExpired,
      video: {
        _id: video._id,
        videotitle: video.videotitle,
        isPremium: video.isPremium,
        minTier: requiredMinTier,
        isCourse: video.isCourse,
        courseTitle: video.courseTitle,
      },
      access: {
        allowed: hasFullAccess,
        previewOnly: !hasFullAccess,
        previewDurationSeconds: video.previewDuration || 30,
        maxAllowedQuality: qualityMap[userTier] || "480p",
        adFree: userLevel > 0,
        reason: hasFullAccess
          ? "Full playback authorized"
          : `This video is exclusive to ${requiredMinTier}+ members. Enjoy a 30-second preview, or upgrade your plan for unlimited streaming!`,
      },
    });
  } catch (error) {
    console.error("Error in checkVideoAccess:", error);
    return res.status(500).json({ success: false, message: "Failed to verify video access" });
  }
};
