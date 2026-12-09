# YourTube Frontend (`yourtube/`)

Next.js 16 (Pages Router) frontend for **YourTube**, featuring a custom HTML5 video player, real-time WebRTC video calling UI, creator channel management, live search, and Razorpay subscription checkout.

## Scripts

```bash
npm run dev     # Start Next.js development server on http://localhost:3000
npm run build   # Type-check and build production bundle (next build --webpack)
npm run start   # Start production server
```

## Key Pages (`src/pages/`)

- `/` — Home feed with category tabs and video grid
- `/watch/[id]` — Custom video player, theater mode, video info, comments, and related videos
- `/channel/[id]` — Channel header, uploader with thumbnail capture, channel-scoped videos, and delete controls
- `/search` — Live video search results
- `/meeting` — Real-time WebRTC group video calls, screen share, chat, and host moderation
- `/history`, `/liked`, `/watch-later`, `/downloads` — User-scoped video playlists and download quota tracker
- `/subscriptions`, `/security`, `/moderation` — Plan upgrades, device/OTP security, and comment moderation

For full-stack setup and backend environment details, see the root [README.md](../README.md).
