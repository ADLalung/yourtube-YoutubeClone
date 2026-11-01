import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import bodyParser from 'body-parser'
import mongoose from 'mongoose'
import userroutes from './routes/auth.js'
import videoroutes from './routes/video.js'
import path from "path"

import likeroutes from './routes/like.js'
import watchlaterroutes from './routes/watchlater.js'
import historyroutes from './routes/history.js'
import commentroutes from './routes/comment.js'
import downloadroutes from './routes/download.js'
import Subscription from './Models/Subscription.js'

dotenv.config()
const app=express()

const ensureDefaultSubscriptions = async () => {
  const tiers = [
    { tierName: 'Free', dailyLimit: 1, monthlyLimit: 30, maxDevices: 1 },
    { tierName: 'Bronze', dailyLimit: 10, monthlyLimit: 300, maxDevices: 2 },
    { tierName: 'Silver', dailyLimit: 30, monthlyLimit: 900, maxDevices: 5 },
    { tierName: 'Gold', dailyLimit: 999, monthlyLimit: 30000, maxDevices: 10 },
  ];

  for (const tier of tiers) {
    await Subscription.updateOne(
      { tierName: tier.tierName },
      { $set: { dailyLimit: tier.dailyLimit, monthlyLimit: tier.monthlyLimit, maxDevices: tier.maxDevices } },
      { upsert: true }
    );
  }
};

app.use(cors())
app.use(express.json({ limit:"30mb", extended:true }))
app.use(express.urlencoded({ limit:"30mb", extended:true }))
app.use("/uploads", express.static(path.join("uploads")))

app.get("/",(req,res)=>{
    res.send("Your tube backend is working")
})

app.use(bodyParser.json())
app.use("/user", userroutes)
app.use("/video", videoroutes)
app.use("/like", likeroutes)
app.use("/watch", watchlaterroutes)
app.use("/history", historyroutes)
app.use("/comment", commentroutes)
app.use("/download", downloadroutes)
app.use("/downloads", downloadroutes)

const PORT = process.env.PORT || 5000
const DBURL = process.env.DB_URL

console.log("Attempting to connect to MongoDB:", DBURL ? "✓ DB_URL found" : "✗ DB_URL missing")

mongoose.connect(DBURL, {
    serverSelectionTimeoutMS: 30000,
    socketTimeoutMS: 30000,
    connectTimeoutMS: 30000
}).then(async ()=>{
    console.log("✓ MongoDB connected successfully")
    await ensureDefaultSubscriptions();
    console.log("✓ Subscription tiers ensured")
    app.listen(PORT, "0.0.0.0", ()=>{console.log(`✓ Server running on port ${PORT}`)})
}).catch((error)=>{
    console.error("✗ MongoDB connection error:", error.message)
    console.error("Full error:", error)
    process.exit(1)
})
