import mongoose from "mongoose";

const otpChallengeSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "user",
      required: true,
      index: true,
    },
    loginRecordId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "LoginRecord",
      required: true,
    },
    challengeToken: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    otpHash: { type: String, required: true },
    channel: {
      type: String,
      enum: ["email", "sms"],
      required: true,
    },
    destination: { type: String, required: true },
    maskedDestination: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },
    resendCount: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true, index: true },
    verified: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model("OtpChallenge", otpChallengeSchema);
