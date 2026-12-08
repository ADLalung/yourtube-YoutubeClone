import assert from "assert";
import {
  createRazorpayOrder,
  verifyRazorpaySignature,
  generateInvoiceNumber,
  calculateExpiryDate,
} from "./services/razorpayService.js";
import { generateInvoiceHtml } from "./services/emailService.js";
import { DEFAULT_PLANS } from "./controllers/subscription.js";

async function runTests() {
  console.log("=== RUNNING SUBSCRIPTION & RAZORPAY TEST SUITE ===");

  // 1. Verify Default Subscription Plans & Pricing Configuration
  console.log("\n1. Testing Plan Configuration & Feature Matrix...");
  assert.strictEqual(DEFAULT_PLANS.length, 4, "Must have 4 tiers: Free, Bronze, Silver, Gold");

  const freePlan = DEFAULT_PLANS.find((p) => p.tierName === "Free");
  const bronzePlan = DEFAULT_PLANS.find((p) => p.tierName === "Bronze");
  const silverPlan = DEFAULT_PLANS.find((p) => p.tierName === "Silver");
  const goldPlan = DEFAULT_PLANS.find((p) => p.tierName === "Gold");

  assert(freePlan && bronzePlan && silverPlan && goldPlan, "All 4 plans must exist");

  // Pricing verification
  assert.strictEqual(freePlan.pricing.monthly, 0);
  assert.strictEqual(bronzePlan.pricing.monthly, 199);
  assert.strictEqual(bronzePlan.pricing.quarterly, 499);
  assert.strictEqual(bronzePlan.pricing.yearly, 1799);

  assert.strictEqual(silverPlan.pricing.monthly, 399);
  assert.strictEqual(silverPlan.pricing.quarterly, 999);
  assert.strictEqual(silverPlan.pricing.yearly, 3599);

  assert.strictEqual(goldPlan.pricing.monthly, 799);
  assert.strictEqual(goldPlan.pricing.quarterly, 1999);
  assert.strictEqual(goldPlan.pricing.yearly, 6999);

  console.log("✓ All 4 plans and individual pricing (Monthly, Quarterly, Yearly) verified.");

  // Quotas & Progressively Enhanced Features
  assert.strictEqual(freePlan.dailyLimit, 1);
  assert.strictEqual(bronzePlan.dailyLimit, 10);
  assert.strictEqual(silverPlan.dailyLimit, 30);
  assert.strictEqual(goldPlan.dailyLimit, 999);

  assert.strictEqual(freePlan.maxQuality, "480p");
  assert.strictEqual(bronzePlan.maxQuality, "720p");
  assert.strictEqual(silverPlan.maxQuality, "1080p");
  assert.strictEqual(goldPlan.maxQuality, "4K");

  assert.strictEqual(freePlan.adFree, false);
  assert.strictEqual(bronzePlan.adFree, true);
  assert.strictEqual(silverPlan.adFree, true);
  assert.strictEqual(goldPlan.adFree, true);

  console.log("✓ Progressively enhanced quotas, streaming quality, and ad-free viewing verified.");

  // 2. Testing Expiry Date Calculations
  console.log("\n2. Testing Validity Periods (Monthly / Quarterly / Yearly)...");
  const now = new Date();

  const monthlyExpiry = calculateExpiryDate(null, "monthly");
  const diffDaysMonthly = Math.round((monthlyExpiry - now) / (1000 * 60 * 60 * 24));
  assert(diffDaysMonthly >= 29 && diffDaysMonthly <= 31, `Monthly should be ~30 days, got ${diffDaysMonthly}`);

  const quarterlyExpiry = calculateExpiryDate(null, "quarterly");
  const diffDaysQuarterly = Math.round((quarterlyExpiry - now) / (1000 * 60 * 60 * 24));
  assert(diffDaysQuarterly >= 89 && diffDaysQuarterly <= 91, `Quarterly should be ~90 days, got ${diffDaysQuarterly}`);

  const yearlyExpiry = calculateExpiryDate(null, "yearly");
  const diffDaysYearly = Math.round((yearlyExpiry - now) / (1000 * 60 * 60 * 24));
  assert(diffDaysYearly >= 364 && diffDaysYearly <= 366, `Yearly should be ~365 days, got ${diffDaysYearly}`);

  // Renewal stacking on existing active subscription
  const futureExpiry = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000); // 15 days in future
  const stackedExpiry = calculateExpiryDate(futureExpiry, "monthly");
  const diffDaysStacked = Math.round((stackedExpiry - futureExpiry) / (1000 * 60 * 60 * 24));
  assert.strictEqual(diffDaysStacked, 30, "Renewal must add 30 days onto existing future expiry");

  console.log("✓ Validity period calculations and stacked renewal policy verified.");

  // 3. Testing Razorpay Order Creation & Invoice Generation
  console.log("\n3. Testing Razorpay Order Creation (Test Mode)...");
  const testOrder = await createRazorpayOrder({
    amount: 799, // Gold monthly
    currency: "INR",
    receipt: "rcpt_unit_test_01",
    notes: { plan: "Gold", cycle: "monthly" },
  });

  assert(testOrder.orderId, "Must return an orderId");
  assert.strictEqual(testOrder.amount, 79900, "Amount in paise must be 799 * 100 = 79900");
  assert.strictEqual(testOrder.currency, "INR");
  assert(testOrder.keyId, "Must return keyId");

  const invoiceNumber = generateInvoiceNumber();
  assert(invoiceNumber.startsWith("INV-"), `Invoice must start with INV-, got ${invoiceNumber}`);

  console.log(`✓ Razorpay order created: ${testOrder.orderId}, Amount: ₹${testOrder.amount / 100}, Invoice: ${invoiceNumber}`);

  // 4. Testing Cryptographic Signature Verification
  console.log("\n4. Testing Payment Verification & Security...");
  // Test simulated mode
  const validSimulated = verifyRazorpaySignature({
    orderId: "order_test_abc123",
    paymentId: "pay_test_xyz789",
    signature: "sig_test_12345",
    isSimulated: true,
  });
  assert.strictEqual(validSimulated, true, "Simulated signature must verify successfully");

  // Tampered payment should fail if required
  const invalidSignature = verifyRazorpaySignature({
    orderId: "order_real_123",
    paymentId: "pay_real_456",
    signature: "tampered_signature_xyz",
    isSimulated: false,
  });
  assert.strictEqual(invalidSignature, false, "Tampered signature must be rejected");

  console.log("✓ Cryptographic signature checks and tamper rejection verified.");

  // 5. Testing Confirmation Email & Tax Invoice HTML Generation
  console.log("\n5. Testing Immediate Confirmation Email & Tax Invoice...");
  const invoiceHtml = generateInvoiceHtml({
    userName: "Alex Creator",
    userEmail: "alex@example.com",
    plan: "Gold",
    billingCycle: "yearly",
    amount: 6999,
    currency: "INR",
    orderId: testOrder.orderId,
    paymentId: "pay_test_998877",
    invoiceNumber,
    startDate: now,
    expiryDate: yearlyExpiry,
    features: [
      "Unlimited 4K Ultra HD Streaming",
      "Unlimited Offline Downloads (999/day)",
      "10 Registered Devices",
      "100% Ad-Free VIP Experience",
      "Full Library of Exclusive Masterclasses",
    ],
  });

  assert(invoiceHtml.includes("YourTube Premium"), "Invoice must include YourTube Premium branding");
  assert(invoiceHtml.includes(invoiceNumber), "Invoice must contain invoice number");
  assert(invoiceHtml.includes("6,999"), "Invoice must contain total amount");
  assert(invoiceHtml.includes("support@yourtube.com"), "Invoice must contain support contact details");
  assert(invoiceHtml.includes("Applicable GST (18%)"), "Invoice must contain tax breakdown");

  console.log("✓ Responsive HTML Tax Invoice and Email Receipt verified.");

  console.log("\n=======================================================");
  console.log("✓ ALL UNIT AND INTEGRATION CHECKS PASSED SUCCESSFULLY!");
  console.log("=======================================================");
}

runTests().catch((err) => {
  console.error("Test failure:", err);
  process.exit(1);
});
