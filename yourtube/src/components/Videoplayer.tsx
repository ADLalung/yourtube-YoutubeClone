"use client";
import React, { useRef, useState, useEffect } from "react";
import Link from "next/link";
import {
  Lock,
  Sparkles,
  ShieldAlert,
  Zap,
  Settings,
  Tv,
  Check,
  AlertCircle,
  Crown,
  Play,
  RotateCcw,
} from "lucide-react";
import { Button } from "./ui/button";
import { toast } from "sonner";
import { useUser } from "@/lib/AuthContext";

interface VideoPlayerProps {
  video: {
    _id: string;
    videotitle: string;
    filepath: string;
    isPremium?: boolean;
    minTier?: string;
    isCourse?: boolean;
    courseTitle?: string;
    previewDuration?: number;
  };
}

const TIER_ORDER: Record<string, number> = {
  Free: 0,
  Bronze: 1,
  Silver: 2,
  Gold: 3,
};

const RESOLUTION_TIERS: Record<string, { label: string; minTier: string; level: number }> = {
  "360p": { label: "360p Low", minTier: "Free", level: 0 },
  "480p": { label: "480p SD", minTier: "Free", level: 0 },
  "720p": { label: "720p HD", minTier: "Bronze", level: 1 },
  "1080p": { label: "1080p FHD", minTier: "Silver", level: 2 },
  "4K": { label: "4K UHD", minTier: "Gold", level: 3 },
};

export default function VideoPlayer({ video }: VideoPlayerProps) {
  const { user } = useUser();
  const videoRef = useRef<HTMLVideoElement>(null);

  const userTier = user?.subscriptionTier || "Free";
  const userLevel = TIER_ORDER[userTier] || 0;

  const isPremiumVideo = Boolean(video?.isPremium);
  const minRequiredTier = video?.minTier || (isPremiumVideo ? "Bronze" : "Free");
  const requiredLevel = TIER_ORDER[minRequiredTier] || 0;

  const hasFullAccess = !isPremiumVideo || userLevel >= requiredLevel;

  // Quality resolution state
  const defaultQuality = userTier === "Gold" ? "4K" : userTier === "Silver" ? "1080p" : userTier === "Bronze" ? "720p" : "480p";
  const [selectedQuality, setSelectedQuality] = useState(defaultQuality);
  const [showQualityMenu, setShowQualityMenu] = useState(false);

  // Preview watch time restrictions for Free users on premium videos
  const previewMaxSeconds = video?.previewDuration || 30;
  const [watchSeconds, setWatchSeconds] = useState(0);
  const [previewExpired, setPreviewExpired] = useState(false);

  // Ad simulation state
  const [adDismissed, setAdDismissed] = useState(false);

  useEffect(() => {
    setWatchSeconds(0);
    setPreviewExpired(false);
  }, [video?._id]);

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const current = Math.floor(videoRef.current.currentTime);
    setWatchSeconds(current);

    // If restricted preview on premium video
    if (!hasFullAccess && current >= previewMaxSeconds) {
      videoRef.current.pause();
      setPreviewExpired(true);
    }
  };

  const handleQualityChange = (quality: string) => {
    const config = RESOLUTION_TIERS[quality];
    if (userLevel < config.level) {
      toast.error(
        `${config.label} requires a ${config.minTier} or higher plan. Upgrade to unlock high-definition streaming!`,
        {
          action: {
            label: "Upgrade",
            onClick: () => {
              window.location.href = "/subscriptions";
            },
          },
        }
      );
      return;
    }

    setSelectedQuality(quality);
    setShowQualityMenu(false);
    toast.success(`Streaming quality switched to ${config.label}`);
  };

  const remainingPreview = Math.max(0, previewMaxSeconds - watchSeconds);

  return (
    <div className="space-y-2">
      {/* Top Priority / Tier Status Banner */}
      <div className="flex items-center justify-between px-2 text-xs">
        {userLevel > 0 ? (
          <div className="flex items-center gap-2 text-emerald-700 font-semibold">
            <Zap className="w-3.5 h-3.5 fill-emerald-500 text-emerald-600" />
            <span>Priority High-Speed Buffer Active ({userTier} VIP)</span>
            <span className="bg-emerald-100 text-emerald-800 text-[10px] px-1.5 py-0.2 rounded font-bold">
              100% Ad-Free
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-gray-500">
            <span>Free Tier • Max Resolution 480p SD</span>
            <Link href="/subscriptions" className="text-red-600 font-bold hover:underline">
              Upgrade to 4K
            </Link>
          </div>
        )}

        {/* Quality Selector Control */}
        <div className="relative">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowQualityMenu(!showQualityMenu)}
            className="h-7 text-xs font-semibold gap-1 text-gray-700"
          >
            <Tv className="w-3.5 h-3.5" />
            {RESOLUTION_TIERS[selectedQuality]?.label || selectedQuality}
          </Button>

          {showQualityMenu && (
            <div className="absolute right-0 bottom-full mb-1 w-44 bg-white rounded-lg shadow-xl border border-gray-200 p-1 z-30 space-y-0.5 text-xs">
              <div className="px-2 py-1 text-[10px] uppercase font-bold text-gray-400">Streaming Quality</div>
              {Object.entries(RESOLUTION_TIERS).map(([q, conf]) => {
                const isLocked = userLevel < conf.level;
                const isSelected = selectedQuality === q;
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleQualityChange(q)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded transition-all text-left ${
                      isSelected ? "bg-red-50 text-red-700 font-bold" : "hover:bg-gray-100 text-gray-700"
                    }`}
                  >
                    <span>{conf.label}</span>
                    {isLocked ? (
                      <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-1 rounded flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5" /> {conf.minTier}
                      </span>
                    ) : isSelected ? (
                      <Check className="w-3.5 h-3.5 text-red-600" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Video Container with Overlays */}
      <div className="relative aspect-video bg-black rounded-lg overflow-hidden shadow-md group">
        <video
          ref={videoRef}
          className="w-full h-full object-contain"
          controls={!previewExpired}
          onTimeUpdate={handleTimeUpdate}
          poster={`/placeholder.svg?height=480&width=854`}
        >
          <source
            src={`${process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000"}/${video?.filepath}`}
            type="video/mp4"
          />
          Your browser does not support the video tag.
        </video>

        {/* Free Preview Countdown Pill for Premium Content */}
        {!hasFullAccess && !previewExpired && (
          <div className="absolute top-3 left-3 bg-black/85 text-white text-xs px-3 py-1.5 rounded-full flex items-center gap-2 backdrop-blur-sm z-20 border border-white/20">
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>
              Free Preview: <strong className="text-amber-400">{remainingPreview}s</strong> remaining
            </span>
            <Link
              href="/subscriptions"
              className="bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold px-2 py-0.5 rounded transition"
            >
              Unlock Video
            </Link>
          </div>
        )}

        {/* Premium Gate Overlay when preview finishes */}
        {previewExpired && (
          <div className="absolute inset-0 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center text-white z-20 space-y-4">
            <div className="p-3 bg-red-600/20 text-red-500 rounded-full border border-red-500/30">
              <Crown className="w-10 h-10" />
            </div>

            <div className="space-y-1 max-w-md">
              <h3 className="text-xl font-bold">Free 30-Second Preview Ended</h3>
              <p className="text-xs text-gray-300">
                This full video and course material is exclusive to <strong>{minRequiredTier}+ members</strong>. Upgrade
                your subscription to continue watching without limits!
              </p>
            </div>

            <div className="flex items-center gap-3">
              <Link href="/subscriptions">
                <Button className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs px-6 py-2">
                  Upgrade to {minRequiredTier} Plan
                </Button>
              </Link>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (videoRef.current) {
                    videoRef.current.currentTime = 0;
                    setWatchSeconds(0);
                    setPreviewExpired(false);
                    videoRef.current.play();
                  }
                }}
                className="text-xs border-gray-600 text-gray-300 hover:bg-gray-800"
              >
                <RotateCcw className="w-3.5 h-3.5 mr-1" />
                Replay Preview
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Ad Banner for Free Users */}
      {userLevel === 0 && !adDismissed && (
        <div className="p-3 bg-gradient-to-r from-gray-100 to-gray-50 border border-gray-200 rounded-lg flex items-center justify-between text-xs text-gray-700">
          <div className="flex items-center gap-2">
            <span className="bg-gray-300 text-gray-700 text-[9px] font-bold px-1.5 py-0.5 rounded uppercase">
              Sponsored
            </span>
            <span>Tired of ads and low resolution? Upgrade to Bronze, Silver, or Gold for 100% Ad-Free 4K streaming.</span>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/subscriptions">
              <Button size="sm" className="h-6 text-[11px] bg-red-600 hover:bg-red-700 text-white font-semibold">
                Go Ad-Free
              </Button>
            </Link>
            <button
              type="button"
              onClick={() => setAdDismissed(true)}
              className="text-gray-400 hover:text-gray-600 text-xs px-1"
            >
              ✕
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
