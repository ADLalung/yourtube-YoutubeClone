import mongoose from "mongoose";

const subscriptionSchema = new mongoose.Schema({
  tierName: {
    type: String,
    required: true,
    unique: true,
    enum: ["Free", "Bronze", "Silver", "Gold"],
  },
  dailyLimit: {
    type: Number,
    required: true,
    min: 0,
  },
  monthlyLimit: {
    type: Number,
    required: true,
    default: 30,
    min: 0,
  },
  maxDevices: {
    type: Number,
    required: true,
    default: 1,
    min: 1,
  },
});

export default mongoose.model("subscription", subscriptionSchema);
