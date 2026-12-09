# YourTube — Full-Stack Video Streaming & Real-Time Conferencing Platform

YourTube is a full-stack YouTube-inspired web application built with **Next.js 16 (Pages Router, TypeScript, Tailwind CSS)** and **Node.js / Express 5 / MongoDB / Socket.IO**. It supports video uploads with thumbnails, a custom HTML5 video player, tiered subscriptions with Razorpay payments, real-time WebRTC group video calls, comment moderation, and account security controls.

---

## Features

- **Custom HTML5 Video Player**: Play/pause, `±10s` seek, draggable volume, playback speeds (`0.5×`–`2×`), in-player quality selector (`360p`–`4K` tier-gated), Picture-in-Picture, theater & fullscreen modes, timeline hover frame previews, subtitles toggle, autoplay countdown, progress resume, single-active-video lock, and full keyboard shortcuts.
- **Real-Time Video Calling (`/meeting`)**: WebRTC mesh + Socket.IO signaling supporting 1-to-1 and group rooms, passcode protection, participant limits, screen sharing, camera switching, raise hand, in-call chat (messages, emojis, file sharing), host/co-host moderation, and host-only local `.webm` recording.
- **Creator Channels & Thumbnails**: Channel-scoped uploads, auto-captured or custom `640×360` JPEG thumbnails, and owner video deletion with cascade cleanup.
- **Search & Playlists**: Live search across titles, channels, courses, and categories, voice search (`SpeechRecognition`), Watch History, Liked Videos, Watch Later, and Downloads.
- **Subscriptions & Payments**: `Free`, `Bronze`, `Silver`, and `Gold` tiers with Razorpay checkout, invoices, download quotas, and automatic expiration lifecycle checks.
- **Security & Moderation**: Firebase Google Auth + JWT sessions, OTP verification, trusted device management, IST-adaptive theme, and comment moderation/translation.

---

## Project Structure

```text
yourtube-YoutubeClone/
├── server/                 # Express 5 API, MongoDB models, Socket.IO signaling
│   ├── controllers/        # auth, comment, download, history, like, security, subscription, video, watchlater
│   ├── Models/             # Mongoose schemas
│   ├── routes/             # Express route handlers
│   ├── services/           # Email, OTP, Razorpay, and translation services
│   ├── socket/             # meetingSocket.js (WebRTC signaling & room moderation)
│   └── index.js            # Server entry point
└── yourtube/               # Next.js 16 frontend
    └── src/
        ├── components/     # Videoplayer, Meeting, VideoUploader, VideoThumbnail, SearchResult, etc.
        ├── lib/            # AuthContext, axiosinstance, firebase, razorpay, deviceClient
        └── pages/          # Next.js Pages Router views
```

---

## Getting Started

### 1. Backend Setup (`server/`)
```bash
cd server
npm install
cp .env.example .env
# Fill in DB_URL, JWT_SECRET, OTP_SECRET, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, etc.
npm run dev
```
The backend runs on `http://localhost:5000` by default.

### 2. Frontend Setup (`yourtube/`)
```bash
cd yourtube
npm install
cp .env.example .env.local
# Set NEXT_PUBLIC_BACKEND_URL=http://localhost:5000 and Firebase / Razorpay keys
npm run dev
```
Open `http://localhost:3000` in your browser.

---

## Environment Variables

### Backend (`server/.env`)
- `DB_URL` — MongoDB connection string
- `PORT` — Server port (default `5000`)
- `JWT_SECRET`, `OTP_SECRET`, `CAPTCHA_SECRET` — Security secrets
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — Razorpay credentials
- `BREVO_API_KEY` / `RESEND_API_KEY` / `EMAIL_*` — Email delivery configuration

### Frontend (`yourtube/.env.local`)
- `NEXT_PUBLIC_BACKEND_URL` — Backend API & Socket.IO base URL
- `NEXT_PUBLIC_RAZORPAY_KEY_ID` — Razorpay public key
- `NEXT_PUBLIC_FIREBASE_*` — Firebase authentication config
- `NEXT_PUBLIC_TURN_URL`, `NEXT_PUBLIC_TURN_USERNAME`, `NEXT_PUBLIC_TURN_CREDENTIAL` *(optional)* — TURN relay credentials for cross-network WebRTC calls

---

## Build & Verification

```bash
# Frontend TypeScript & production build
cd yourtube
npm run build

# Backend syntax check
node --check server/index.js
```
