import express from "express";
import {
  getSubscriptionPlans,
  getUserSubscriptionStatus,
  createOrder,
  verifyPayment,
  handlePaymentFailed,
  handlePaymentCancelled,
  getBillingHistory,
  getInvoice,
  cancelSubscription,
  downgradeSubscription,
  toggleAutoRenew,
  checkVideoAccess,
} from "../controllers/subscription.js";

const router = express.Router();

router.get("/plans", getSubscriptionPlans);
router.get("/status/:userId", getUserSubscriptionStatus);
router.post("/create-order", createOrder);
router.post("/verify-payment", verifyPayment);
router.post("/payment-failed", handlePaymentFailed);
router.post("/payment-cancelled", handlePaymentCancelled);
router.get("/billing-history/:userId", getBillingHistory);
router.get("/invoice/:transactionId", getInvoice);
router.post("/cancel", cancelSubscription);
router.post("/downgrade", downgradeSubscription);
router.post("/toggle-auto-renew", toggleAutoRenew);
router.post("/check-access/:videoId", checkVideoAccess);

export default router;
