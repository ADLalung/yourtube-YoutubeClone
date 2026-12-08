import mongoose from "mongoose";

const invoiceItemSchema = new mongoose.Schema({
  description: { type: String, required: true },
  amount: { type: Number, required: true },
  tax: { type: Number, default: 0 },
});

const paymentTransactionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    userEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    userName: {
      type: String,
      default: "Valued Subscriber",
    },
    plan: {
      type: String,
      required: true,
      enum: ["Free", "Bronze", "Silver", "Gold"],
    },
    billingCycle: {
      type: String,
      required: true,
      enum: ["monthly", "quarterly", "yearly"],
      default: "monthly",
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: "INR",
      uppercase: true,
    },
    orderId: {
      type: String,
      required: true,
      index: true,
    },
    paymentId: {
      type: String,
      index: true,
    },
    signature: {
      type: String,
    },
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    paymentStatus: {
      type: String,
      enum: ["created", "pending", "completed", "failed", "cancelled", "refunded"],
      default: "created",
      index: true,
    },
    paymentMethod: {
      type: String,
      default: "Razorpay (Test Mode)",
    },
    subscriptionStartDate: {
      type: Date,
      default: Date.now,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    autoRenew: {
      type: Boolean,
      default: true,
    },
    failureReason: {
      type: String,
    },
    emailSent: {
      type: Boolean,
      default: false,
    },
    invoiceDetails: {
      subtotal: { type: Number, default: 0 },
      taxRate: { type: Number, default: 18 }, // 18% GST standard
      taxAmount: { type: Number, default: 0 },
      discountAmount: { type: Number, default: 0 },
      totalAmount: { type: Number, default: 0 },
      billingAddress: { type: String, default: "India (Digital Services)" },
      items: [invoiceItemSchema],
      features: [String],
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for fast lookup
paymentTransactionSchema.index({ userId: 1, createdAt: -1 });
paymentTransactionSchema.index({ orderId: 1, paymentStatus: 1 });

export default mongoose.model("payment_transaction", paymentTransactionSchema);
