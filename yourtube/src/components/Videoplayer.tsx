"use client";
import React, { useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Lock,
  Zap,
  Tv,
  Check,
  Crown,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  Volume1,
  VolumeX,
  Maximize,
  Minimize,
  Loader2,
  Gauge,
  PictureInPicture2,
  RectangleHorizontal,
  Captions,
  SkipForward,
  CheckCircle2,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import { toast } from "sonner";
import { useUser } from "@/lib/AuthContext";

export interface VideoSubtitleTrack {
  src: string;
  label: string;
  srclang: string;
  default?: boolean;
}

export interface NextVideoItem {
  _id: string;
  videotitle: string;
  filepath?: string;
  videochanel?: string;
}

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
    thumbnail?: string;
    subtitles?: VideoSubtitleTrack[];
  };
  nextVideo?: NextVideoItem | null;
  onNextVideo?: (videoId: string) => void;
  isTheater?: boolean;
  onToggleTheater?: () => void;
  completionThreshold?: number; // Default 0.9 (90%)
}

const TIER_ORDER: Record<string, number> = {
  Free: 0,
  Bronze: 1,
  Silver: 2,
  Gold: 3,
};

const RESOLUTION_TIERS: Record<
  string,
  { label: string; shortLabel: string; minTier: string; level: number }
> = {
  "360p": { label: "360p Low", shortLabel: "360p", minTier: "Free", level: 0 },
  "480p": { label: "480p SD", shortLabel: "480p", minTier: "Free", level: 0 },
  "720p": { label: "720p HD", shortLabel: "720p", minTier: "Bronze", level: 1 },
  "1080p": { label: "1080p FHD", shortLabel: "1080p", minTier: "Silver", level: 2 },
  "4K": { label: "4K UHD", shortLabel: "4K", minTier: "Gold", level: 3 },
};

const PLAYBACK_SPEEDS = [0.5, 1, 1.25, 1.5, 2];
const AUTOPLAY_SECONDS = 5;
const LARGE_SKIP_SECONDS = 30;
const NORMAL_SKIP_SECONDS = 10;

interface SavedProgress {
  currentTime: number;
  duration: number;
  percentage: number;
  completed: boolean;
  updatedAt: number;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function VideoPlayer({
  video,
  nextVideo = null,
  onNextVideo,
  isTheater = false,
  onToggleTheater,
  completionThreshold = 0.9,
}: VideoPlayerProps) {
  const { user } = useUser();
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewVideoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const hideControlsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const osdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const qualityMenuRef = useRef<HTMLDivElement>(null);
  const speedMenuRef = useRef<HTMLDivElement>(null);
  const lastSavedTimeRef = useRef<number>(0);
  const resumedRef = useRef<boolean>(false);

  const userTier = user?.subscriptionTier || "Free";
  const userLevel = TIER_ORDER[userTier] || 0;

  const isPremiumVideo = Boolean(video?.isPremium);
  const minRequiredTier = video?.minTier || (isPremiumVideo ? "Bronze" : "Free");
  const requiredLevel = TIER_ORDER[minRequiredTier] || 0;
  const hasFullAccess = !isPremiumVideo || userLevel >= requiredLevel;

  const backendBase = (process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000").replace(/\/+$/, "");
  const rawPath = (video?.filepath || "").replace(/^\/+/, "");
  const videoSrc = rawPath.startsWith("http") ? rawPath : `${backendBase}/${rawPath}`;
  const progressStorageKey = `yt_watch_progress_${user?._id || "guest"}_${video?._id}`;

  // Quality & speed state
  const defaultQuality =
    userTier === "Gold" ? "4K" : userTier === "Silver" ? "1080p" : userTier === "Bronze" ? "720p" : "480p";
  const [selectedQuality, setSelectedQuality] = useState(defaultQuality);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);

  // Playback state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isPiP, setIsPiP] = useState(false);
  const [pipSupported, setPipSupported] = useState(false);
  const [captionsEnabled, setCaptionsEnabled] = useState(false);
  const [hasCaptions, setHasCaptions] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [osdText, setOsdText] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Timeline hover preview state
  const [hoverPreview, setHoverPreview] = useState<{
    time: number;
    percent: number;
  } | null>(null);

  // Autoplay countdown state
  const [autoplayCountdown, setAutoplayCountdown] = useState<number | null>(null);

  // Preview watch time restrictions for Free users on premium videos
  const previewMaxSeconds = video?.previewDuration || 30;
  const [watchSeconds, setWatchSeconds] = useState(0);
  const [previewExpired, setPreviewExpired] = useState(false);

  // Ad simulation state
  const [adDismissed, setAdDismissed] = useState(false);

  const showOsd = useCallback((text: string) => {
    setOsdText(text);
    if (osdTimerRef.current) clearTimeout(osdTimerRef.current);
    osdTimerRef.current = setTimeout(() => setOsdText(null), 900);
  }, []);

  // Persist watch progress helper
  const saveProgress = useCallback(
    (time: number, totalDuration: number) => {
      if (typeof window === "undefined" || !video?._id || !totalDuration || totalDuration <= 0) return;
      const percentage = Math.min(1, Math.max(0, time / totalDuration));
      const completed = percentage >= completionThreshold;
      const payload: SavedProgress = {
        currentTime: time,
        duration: totalDuration,
        percentage,
        completed,
        updatedAt: Date.now(),
      };
      try {
        localStorage.setItem(progressStorageKey, JSON.stringify(payload));
        if (completed) {
          setIsCompleted(true);
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    [video?._id, completionThreshold, progressStorageKey]
  );

  // Check PiP support on mount
  useEffect(() => {
    setPipSupported(typeof document !== "undefined" && Boolean(document.pictureInPictureEnabled));
  }, []);

  // Reset state when video changes
  useEffect(() => {
    setWatchSeconds(0);
    setPreviewExpired(false);
    setVideoError(null);
    setCurrentTime(0);
    setDuration(0);
    setBufferedEnd(0);
    setIsPlaying(false);
    setShowQualityMenu(false);
    setShowSpeedMenu(false);
    setAutoplayCountdown(null);
    setHoverPreview(null);
    lastSavedTimeRef.current = 0;
    resumedRef.current = false;

    if (typeof window !== "undefined" && video?._id) {
      try {
        const raw = localStorage.getItem(progressStorageKey);
        if (raw) {
          const parsed: SavedProgress = JSON.parse(raw);
          setIsCompleted(Boolean(parsed.completed));
        } else {
          setIsCompleted(false);
        }
      } catch {
        setIsCompleted(false);
      }
    }
  }, [video?._id, progressStorageKey]);

  // Sync default quality when user tier resolves
  useEffect(() => {
    setSelectedQuality(defaultQuality);
  }, [defaultQuality]);

  // Prevent multiple videos from playing simultaneously across the page
  useEffect(() => {
    const handleOtherVideoPlay = (e: Event) => {
      const customEvent = e as CustomEvent<HTMLVideoElement>;
      if (videoRef.current && customEvent.detail !== videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
    };
    window.addEventListener("yt-video-play", handleOtherVideoPlay);
    return () => window.removeEventListener("yt-video-play", handleOtherVideoPlay);
  }, []);

  // Fullscreen & PiP listeners
  useEffect(() => {
    const el = videoRef.current;
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    const onEnterPiP = () => setIsPiP(true);
    const onLeavePiP = () => setIsPiP(false);

    document.addEventListener("fullscreenchange", onFullscreenChange);
    el?.addEventListener("enterpictureinpicture", onEnterPiP);
    el?.addEventListener("leavepictureinpicture", onLeavePiP);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      el?.removeEventListener("enterpictureinpicture", onEnterPiP);
      el?.removeEventListener("leavepictureinpicture", onLeavePiP);
    };
  }, []);

  // Close menus on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (showQualityMenu && qualityMenuRef.current && !qualityMenuRef.current.contains(target)) {
        setShowQualityMenu(false);
      }
      if (showSpeedMenu && speedMenuRef.current && !speedMenuRef.current.contains(target)) {
        setShowSpeedMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showQualityMenu, showSpeedMenu]);

  // Periodic watch progress saving (every 5 seconds while playing)
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      const el = videoRef.current;
      if (el && el.duration > 0) {
        saveProgress(el.currentTime, el.duration);
        lastSavedTimeRef.current = el.currentTime;
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [isPlaying, saveProgress]);

  // Save progress on unmount / page leave
  useEffect(() => {
    const handleBeforeUnload = () => {
      const el = videoRef.current;
      if (el && el.duration > 0 && el.currentTime > 0) {
        saveProgress(el.currentTime, el.duration);
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      handleBeforeUnload();
    };
  }, [saveProgress]);

  // Autoplay countdown timer
  useEffect(() => {
    if (autoplayCountdown === null) return;
    if (autoplayCountdown <= 0) {
      if (nextVideo && onNextVideo) {
        onNextVideo(nextVideo._id);
      }
      setAutoplayCountdown(null);
      return;
    }
    const timer = setTimeout(() => {
      setAutoplayCountdown((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [autoplayCountdown, nextVideo, onNextVideo]);

  const scheduleHideControls = useCallback(() => {
    if (hideControlsTimerRef.current) {
      clearTimeout(hideControlsTimerRef.current);
    }
    setShowControls(true);
    if (isPlaying && !showQualityMenu && !showSpeedMenu && !previewExpired) {
      hideControlsTimerRef.current = setTimeout(() => {
        setShowControls(false);
      }, 2500);
    }
  }, [isPlaying, showQualityMenu, showSpeedMenu, previewExpired]);

  useEffect(() => {
    if (!isPlaying || showQualityMenu || showSpeedMenu || previewExpired) {
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
      setShowControls(true);
    } else {
      scheduleHideControls();
    }
    return () => {
      if (hideControlsTimerRef.current) clearTimeout(hideControlsTimerRef.current);
    };
  }, [isPlaying, showQualityMenu, showSpeedMenu, previewExpired, scheduleHideControls]);

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el || previewExpired) return;
    setAutoplayCountdown(null);
    if (el.paused) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [previewExpired]);

  const toggleMute = useCallback(() => {
    const el = videoRef.current;
    if (!el) return;
    const nextMuted = !el.muted;
    el.muted = nextMuted;
    setIsMuted(nextMuted);
    if (!nextMuted && el.volume === 0) {
      el.volume = 0.5;
      setVolume(0.5);
    }
    showOsd(nextMuted ? "Muted" : `Volume ${Math.round((el.volume || 0.5) * 100)}%`);
  }, [showOsd]);

  const adjustVolume = useCallback(
    (delta: number) => {
      const el = videoRef.current;
      if (!el) return;
      const nextVol = Math.max(0, Math.min(1, Math.round((el.volume + delta) * 100) / 100));
      el.volume = nextVol;
      el.muted = nextVol === 0;
      setVolume(nextVol);
      setIsMuted(nextVol === 0);
      showOsd(`Volume ${Math.round(nextVol * 100)}%`);
    },
    [showOsd]
  );

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = videoRef.current;
    if (!el) return;
    const val = parseFloat(e.target.value);
    el.volume = val;
    el.muted = val === 0;
    setVolume(val);
    setIsMuted(val === 0);
  };

  const toggleFullscreen = useCallback(async () => {
    const container = containerRef.current;
    if (!container) return;
    try {
      if (!document.fullscreenElement) {
        await container.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen errors
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const el = videoRef.current;
    if (!el || !pipSupported) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      toast.error("Picture-in-Picture is not available right now.");
    }
  }, [pipSupported]);

  const toggleCaptions = useCallback(() => {
    const el = videoRef.current;
    if (!el || el.textTracks.length === 0) {
      toast.info("No subtitles or captions available for this video.");
      return;
    }
    const nextState = !captionsEnabled;
    for (let i = 0; i < el.textTracks.length; i++) {
      el.textTracks[i].mode = nextState ? "showing" : "hidden";
    }
    setCaptionsEnabled(nextState);
    showOsd(nextState ? "Captions On" : "Captions Off");
  }, [captionsEnabled, showOsd]);

  const seekBy = useCallback(
    (delta: number) => {
      const el = videoRef.current;
      if (!el || previewExpired) return;
      const maxTime = !hasFullAccess
        ? Math.min(duration || previewMaxSeconds, previewMaxSeconds)
        : duration || el.duration || 0;
      const next = Math.max(0, Math.min(el.currentTime + delta, maxTime));
      el.currentTime = next;
      setCurrentTime(next);
      showOsd(`${delta > 0 ? "+" : ""}${delta}s`);
    },
    [duration, hasFullAccess, previewExpired, previewMaxSeconds, showOsd]
  );

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = videoRef.current;
    if (!el || previewExpired) return;
    let target = parseFloat(e.target.value);
    if (!hasFullAccess && target >= previewMaxSeconds) {
      target = previewMaxSeconds;
    }
    el.currentTime = target;
    setCurrentTime(target);
  };

  const handleSpeedChange = useCallback(
    (speed: number) => {
      const el = videoRef.current;
      if (el) {
        el.playbackRate = speed;
      }
      setPlaybackRate(speed);
      setShowSpeedMenu(false);
      showOsd(`Speed ${speed}×`);
    },
    [showOsd]
  );

  const stepSpeed = useCallback(
    (direction: -1 | 1) => {
      const idx = PLAYBACK_SPEEDS.indexOf(playbackRate);
      const nextIdx = Math.max(0, Math.min(PLAYBACK_SPEEDS.length - 1, idx + direction));
      handleSpeedChange(PLAYBACK_SPEEDS[nextIdx]);
    },
    [playbackRate, handleSpeedChange]
  );

  const handleTimelineMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current;
    if (!bar || !duration || duration <= 0) return;
    const rect = bar.getBoundingClientRect();
    const rawPercent = (e.clientX - rect.left) / rect.width;
    const clampedPercent = Math.max(0, Math.min(1, rawPercent));
    const time = clampedPercent * duration;

    setHoverPreview({ time, percent: clampedPercent * 100 });
    if (previewVideoRef.current && Math.abs(previewVideoRef.current.currentTime - time) > 0.35) {
      previewVideoRef.current.currentTime = time;
    }
  };

  const handleTimeUpdate = () => {
    const el = videoRef.current;
    if (!el) return;
    const exact = el.currentTime;
    const current = Math.floor(exact);
    setCurrentTime(exact);
    setWatchSeconds(current);

    if (el.duration > 0 && exact / el.duration >= completionThreshold && !isCompleted) {
      saveProgress(exact, el.duration);
    }

    if (!hasFullAccess && current >= previewMaxSeconds) {
      el.pause();
      setPreviewExpired(true);
      setShowQualityMenu(false);
      setShowSpeedMenu(false);
    }
  };

  const handleProgress = () => {
    const el = videoRef.current;
    if (!el || el.buffered.length === 0) return;
    setBufferedEnd(el.buffered.end(el.buffered.length - 1));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

    const key = e.key.toLowerCase();

    if (e.key === "<" || (e.shiftKey && e.key === ",")) {
      e.preventDefault();
      stepSpeed(-1);
      return;
    }
    if (e.key === ">" || (e.shiftKey && e.key === ".")) {
      e.preventDefault();
      stepSpeed(1);
      return;
    }

    switch (key) {
      case " ":
      case "k":
        e.preventDefault();
        togglePlay();
        break;
      case "arrowleft":
        e.preventDefault();
        seekBy(e.shiftKey ? -LARGE_SKIP_SECONDS : -NORMAL_SKIP_SECONDS);
        break;
      case "j":
        e.preventDefault();
        seekBy(-NORMAL_SKIP_SECONDS);
        break;
      case "arrowright":
        e.preventDefault();
        seekBy(e.shiftKey ? LARGE_SKIP_SECONDS : NORMAL_SKIP_SECONDS);
        break;
      case "l":
        e.preventDefault();
        seekBy(NORMAL_SKIP_SECONDS);
        break;
      case "arrowup":
        e.preventDefault();
        adjustVolume(0.1);
        break;
      case "arrowdown":
        e.preventDefault();
        adjustVolume(-0.1);
        break;
      case "m":
        e.preventDefault();
        toggleMute();
        break;
      case "f":
        e.preventDefault();
        toggleFullscreen();
        break;
      case "p":
        e.preventDefault();
        togglePiP();
        break;
      case "t":
        e.preventDefault();
        onToggleTheater?.();
        showOsd(!isTheater ? "Theater Mode" : "Default View");
        break;
      case "c":
        e.preventDefault();
        toggleCaptions();
        break;
      case "n":
        if (nextVideo && onNextVideo) {
          e.preventDefault();
          onNextVideo(nextVideo._id);
        }
        break;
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
  const remainingVideoTime = Math.max(0, duration - currentTime);
  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const bufferedPercent = duration > 0 ? Math.min(100, (bufferedEnd / duration) * 100) : 0;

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

        <div className="flex items-center gap-3 text-[11px] font-medium text-gray-500">
          {isCompleted && (
            <span className="flex items-center gap-1 text-emerald-600 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Completed
            </span>
          )}
          <div className="flex items-center gap-1.5">
            <Tv className="w-3.5 h-3.5" />
            <span>{RESOLUTION_TIERS[selectedQuality]?.label || selectedQuality}</span>
          </div>
        </div>
      </div>

      {/* Custom Video Player Container */}
      <div
        ref={containerRef}
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onMouseMove={scheduleHideControls}
        onMouseLeave={() => {
          setHoverPreview(null);
          if (isPlaying && !showQualityMenu && !showSpeedMenu) {
            setShowControls(false);
          }
        }}
        className={`relative bg-black rounded-lg overflow-hidden shadow-md group select-none outline-none ${
          isTheater && !isFullscreen ? "w-full max-h-[78vh] aspect-video mx-auto" : "aspect-video w-full"
        }`}
      >
        <video
          ref={videoRef}
          className="w-full h-full object-contain cursor-pointer"
          controlsList="nodownload"
          onContextMenu={(e) => e.preventDefault()}
          onClick={togglePlay}
          onDoubleClick={toggleFullscreen}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={() => {
            const el = videoRef.current;
            if (!el) return;
            const vidDuration = el.duration || 0;
            setDuration(vidDuration);
            el.playbackRate = playbackRate;
            setHasCaptions(el.textTracks.length > 0);

            // Auto-resume from last watched position
            if (!resumedRef.current && typeof window !== "undefined" && vidDuration > 0) {
              resumedRef.current = true;
              try {
                const raw = localStorage.getItem(progressStorageKey);
                if (raw) {
                  const saved: SavedProgress = JSON.parse(raw);
                  const maxResume = !hasFullAccess
                    ? Math.min(vidDuration - 3, previewMaxSeconds - 2)
                    : vidDuration - 3;
                  if (saved.currentTime > 3 && !saved.completed && saved.currentTime < maxResume) {
                    el.currentTime = saved.currentTime;
                    setCurrentTime(saved.currentTime);
                    toast.info(`Resumed from ${formatTime(saved.currentTime)}`);
                  }
                }
              } catch {
                // Ignore parse error
              }
            }
          }}
          onProgress={handleProgress}
          onPlay={() => {
            setIsPlaying(true);
            setAutoplayCountdown(null);
            if (videoRef.current) {
              window.dispatchEvent(new CustomEvent("yt-video-play", { detail: videoRef.current }));
              document.querySelectorAll("video").forEach((other) => {
                if (other !== videoRef.current && other !== previewVideoRef.current && !other.paused) {
                  other.pause();
                }
              });
            }
          }}
          onPause={() => {
            setIsPlaying(false);
            if (videoRef.current && videoRef.current.duration > 0) {
              saveProgress(videoRef.current.currentTime, videoRef.current.duration);
            }
          }}
          onEnded={() => {
            setIsPlaying(false);
            if (videoRef.current && videoRef.current.duration > 0) {
              saveProgress(videoRef.current.duration, videoRef.current.duration);
            }
            if (hasFullAccess && nextVideo && onNextVideo) {
              setAutoplayCountdown(AUTOPLAY_SECONDS);
            }
          }}
          onWaiting={() => setIsBuffering(true)}
          onCanPlay={() => {
            setIsBuffering(false);
            setVideoError(null);
          }}
          onError={() => {
            setIsBuffering(false);
            setIsPlaying(false);
            setVideoError(
              "Unable to load this video file. Please check your connection or re-upload if the server restarted."
            );
          }}
          src={videoSrc}
          poster={video?.thumbnail || `/placeholder.svg?height=480&width=854`}
        >
          {video?.subtitles?.map((track, idx) => (
            <track
              key={`${track.srclang}-${idx}`}
              kind="subtitles"
              src={track.src}
              srcLang={track.srclang}
              label={track.label}
              default={track.default}
            />
          ))}
          Your browser does not support the video tag.
        </video>

        {/* OSD Feedback Pill (e.g. +10s, Speed, Volume) */}
        {osdText && (
          <div className="absolute top-4 right-4 z-20 bg-black/75 text-white text-xs font-semibold px-3 py-1.5 rounded-md backdrop-blur-sm pointer-events-none">
            {osdText}
          </div>
        )}

        {/* Center Buffering Spinner */}
        {!previewExpired && isBuffering && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
            <div className="p-3 rounded-full bg-black/60 text-white">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
          </div>
        )}

        {/* Video Load Error Overlay */}
        {videoError && (
          <div className="absolute inset-0 bg-black/85 flex flex-col items-center justify-center p-6 text-center text-white z-25 space-y-3">
            <p className="text-sm font-semibold text-red-400">Video Unavailable</p>
            <p className="text-xs text-zinc-300 max-w-md">{videoError}</p>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setVideoError(null);
                if (videoRef.current) {
                  videoRef.current.load();
                  videoRef.current.play().catch(() => {});
                }
              }}
              className="text-xs border-zinc-600 text-white hover:bg-zinc-800"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
              Retry
            </Button>
          </div>
        )}

        {/* Center Play Button (when paused and no autoplay overlay) */}
        {!previewExpired && !videoError && !isPlaying && !isBuffering && autoplayCountdown === null && (
          <button
            type="button"
            aria-label="Play video"
            onClick={togglePlay}
            className="absolute inset-0 flex items-center justify-center z-10 group/play"
          >
            <span className="w-16 h-16 rounded-full bg-black/70 hover:bg-red-600 text-white flex items-center justify-center transition-colors shadow-lg backdrop-blur-sm">
              <Play className="w-7 h-7 fill-white ml-1" />
            </span>
          </button>
        )}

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

        {/* Autoplay Next Video Countdown Overlay */}
        {autoplayCountdown !== null && nextVideo && !previewExpired && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center text-white z-25 space-y-3">
            <p className="text-xs uppercase tracking-wider text-zinc-400 font-semibold">
              Up Next in {autoplayCountdown}s
            </p>
            <h4 className="text-base sm:text-lg font-bold max-w-md line-clamp-2">{nextVideo.videotitle}</h4>
            <div className="flex items-center gap-3 pt-1">
              <Button
                size="sm"
                onClick={() => onNextVideo?.(nextVideo._id)}
                className="bg-red-600 hover:bg-red-700 text-white font-semibold text-xs px-4"
              >
                <SkipForward className="w-3.5 h-3.5 mr-1.5" />
                Play Now
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setAutoplayCountdown(null)}
                className="border-white/30 text-white hover:bg-white/10 text-xs"
              >
                <X className="w-3.5 h-3.5 mr-1" />
                Cancel
              </Button>
            </div>
          </div>
        )}

        {/* Custom Bottom Controls Bar */}
        {!previewExpired && (
          <div
            className={`absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/90 via-black/55 to-transparent pt-10 pb-2.5 px-3 transition-opacity duration-200 ${
              showControls ? "opacity-100" : "opacity-0 pointer-events-none"
            }`}
          >
            {/* Progress / Seek Bar with Hover Frame Preview */}
            <div
              ref={progressBarRef}
              onMouseMove={handleTimelineMouseMove}
              onMouseLeave={() => setHoverPreview(null)}
              className="relative w-full h-3.5 flex items-center mb-1.5 group/seek cursor-pointer"
            >
              {/* Hover Frame Preview Tooltip */}
              {hoverPreview && (
                <div
                  className="pointer-events-none absolute bottom-full mb-3 -translate-x-1/2 flex flex-col items-center bg-zinc-900/95 border border-white/20 rounded-md p-1 shadow-xl z-30"
                  style={{
                    left: `${Math.max(10, Math.min(90, hoverPreview.percent))}%`,
                  }}
                >
                  <video
                    ref={previewVideoRef}
                    src={videoSrc}
                    muted
                    playsInline
                    preload="metadata"
                    className="w-32 aspect-video object-cover rounded bg-black"
                  />
                  <span className="mt-1 text-[10px] font-semibold text-white tabular-nums">
                    {formatTime(hoverPreview.time)}
                  </span>
                </div>
              )}

              <div className="relative w-full h-1 group-hover/seek:h-1.5 bg-white/25 rounded-full overflow-hidden transition-all">
                {/* Buffered */}
                <div
                  className="absolute inset-y-0 left-0 bg-white/40 rounded-full"
                  style={{ width: `${bufferedPercent}%` }}
                />
                {/* Played */}
                <div
                  className="absolute inset-y-0 left-0 bg-red-600 rounded-full"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.1}
                value={currentTime}
                onChange={handleSeek}
                aria-label="Seek video"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div
                className="pointer-events-none absolute w-3 h-3 bg-red-600 rounded-full shadow -translate-x-1/2 scale-0 group-hover/seek:scale-100 transition-transform"
                style={{ left: `${progressPercent}%` }}
              />
            </div>

            {/* Control Buttons Row */}
            <div className="flex items-center justify-between text-white text-xs">
              {/* Left: Play/Pause, -10s/+10s, Next, Volume, Time */}
              <div className="flex items-center gap-1 sm:gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  title={isPlaying ? "Pause (Space / K)" : "Play (Space / K)"}
                  aria-label={isPlaying ? "Pause" : "Play"}
                  className="p-1.5 rounded hover:bg-white/15 transition"
                >
                  {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white" />}
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(-NORMAL_SKIP_SECONDS)}
                  title="Seek backward 10s (Left / J)"
                  aria-label="Seek backward 10 seconds"
                  className="p-1.5 rounded hover:bg-white/15 transition hidden sm:inline-flex items-center"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => seekBy(NORMAL_SKIP_SECONDS)}
                  title="Seek forward 10s (Right / L)"
                  aria-label="Seek forward 10 seconds"
                  className="p-1.5 rounded hover:bg-white/15 transition hidden sm:inline-flex items-center"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>

                {nextVideo && onNextVideo && (
                  <button
                    type="button"
                    onClick={() => onNextVideo(nextVideo._id)}
                    title="Next video (N)"
                    aria-label="Next video"
                    className="p-1.5 rounded hover:bg-white/15 transition hidden sm:inline-flex"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>
                )}

                {/* Volume Control */}
                <div className="flex items-center gap-1 group/vol">
                  <button
                    type="button"
                    onClick={toggleMute}
                    title={isMuted ? "Unmute (M)" : "Mute (M)"}
                    aria-label={isMuted ? "Unmute" : "Mute"}
                    className="p-1.5 rounded hover:bg-white/15 transition"
                  >
                    {isMuted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" />
                    ) : volume < 0.5 ? (
                      <Volume1 className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={isMuted ? 0 : volume}
                    onChange={handleVolumeChange}
                    aria-label="Volume"
                    className="w-0 group-hover/vol:w-16 focus:w-16 transition-all duration-200 accent-red-600 cursor-pointer h-1"
                  />
                </div>

                {/* Time Display: Current / Total (-Remaining) */}
                <span className="text-[11px] font-medium tabular-nums text-white/90 ml-1">
                  {formatTime(currentTime)} <span className="text-white/50">/</span> {formatTime(duration)}
                  <span className="text-white/60 ml-1.5 hidden md:inline">(-{formatTime(remainingVideoTime)})</span>
                </span>
              </div>

              {/* Right: Captions, Speed, Quality, PiP, Theater, Fullscreen */}
              <div className="flex items-center gap-0.5 sm:gap-1.5">
                {/* Subtitles / Captions Toggle */}
                <button
                  type="button"
                  onClick={toggleCaptions}
                  title={hasCaptions ? "Subtitles/CC (C)" : "No subtitles available (C)"}
                  aria-label="Toggle subtitles"
                  className={`p-1.5 rounded hover:bg-white/15 transition relative ${
                    captionsEnabled ? "text-red-400" : hasCaptions ? "text-white" : "text-white/50"
                  }`}
                >
                  <Captions className="w-4 h-4" />
                  {captionsEnabled && (
                    <span className="absolute bottom-0.5 left-1.5 right-1.5 h-0.5 bg-red-500 rounded-full" />
                  )}
                </button>

                {/* Playback Speed Control */}
                <div className="relative" ref={speedMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSpeedMenu((prev) => !prev);
                      setShowQualityMenu(false);
                    }}
                    title="Playback speed (< / >)"
                    aria-label="Playback speed"
                    className="px-2 py-1 rounded hover:bg-white/15 transition flex items-center gap-1 font-semibold text-[11px]"
                  >
                    <Gauge className="w-3.5 h-3.5" />
                    <span>{playbackRate}×</span>
                  </button>

                  {showSpeedMenu && (
                    <div className="absolute right-0 bottom-full mb-2 w-32 max-h-56 overflow-y-auto bg-zinc-900/95 backdrop-blur-md text-white rounded-lg shadow-2xl border border-white/15 p-1 z-30 space-y-0.5 text-xs">
                      <div className="px-2 py-1 text-[10px] uppercase font-bold text-zinc-400">Speed</div>
                      {PLAYBACK_SPEEDS.map((speed) => {
                        const isSelected = playbackRate === speed;
                        return (
                          <button
                            key={speed}
                            type="button"
                            onClick={() => handleSpeedChange(speed)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded transition text-left ${
                              isSelected ? "bg-red-600/25 text-red-400 font-bold" : "hover:bg-white/10 text-zinc-100"
                            }`}
                          >
                            <span>{speed === 1 ? "Normal (1×)" : `${speed}×`}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-red-500" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Quality Selector Control (Inside Player) */}
                <div className="relative" ref={qualityMenuRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setShowQualityMenu((prev) => !prev);
                      setShowSpeedMenu(false);
                    }}
                    title="Streaming quality"
                    aria-label="Video quality"
                    className="px-2 py-1 rounded hover:bg-white/15 transition flex items-center gap-1 font-semibold text-[11px]"
                  >
                    <Tv className="w-3.5 h-3.5" />
                    <span>{RESOLUTION_TIERS[selectedQuality]?.shortLabel || selectedQuality}</span>
                  </button>

                  {showQualityMenu && (
                    <div className="absolute right-0 bottom-full mb-2 w-48 max-h-60 overflow-y-auto bg-zinc-900/95 backdrop-blur-md text-white rounded-lg shadow-2xl border border-white/15 p-1 z-30 space-y-0.5 text-xs">
                      <div className="px-2 py-1 text-[10px] uppercase font-bold text-zinc-400">Streaming Quality</div>
                      {Object.entries(RESOLUTION_TIERS).map(([q, conf]) => {
                        const isLocked = userLevel < conf.level;
                        const isSelected = selectedQuality === q;
                        return (
                          <button
                            key={q}
                            type="button"
                            onClick={() => handleQualityChange(q)}
                            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded transition text-left ${
                              isSelected ? "bg-red-600/25 text-red-400 font-bold" : "hover:bg-white/10 text-zinc-100"
                            }`}
                          >
                            <span>{conf.label}</span>
                            {isLocked ? (
                              <span className="text-[10px] font-bold text-amber-400 bg-amber-500/15 px-1.5 py-0.5 rounded flex items-center gap-1">
                                <Lock className="w-2.5 h-2.5" /> {conf.minTier}
                              </span>
                            ) : isSelected ? (
                              <Check className="w-3.5 h-3.5 text-red-500" />
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Picture-in-Picture Toggle */}
                {pipSupported && (
                  <button
                    type="button"
                    onClick={togglePiP}
                    title="Picture-in-Picture (P)"
                    aria-label="Picture-in-Picture"
                    className={`p-1.5 rounded hover:bg-white/15 transition ${isPiP ? "text-red-400" : ""}`}
                  >
                    <PictureInPicture2 className="w-4 h-4" />
                  </button>
                )}

                {/* Theater Mode Toggle */}
                {onToggleTheater && !isFullscreen && (
                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheater();
                      showOsd(!isTheater ? "Theater Mode" : "Default View");
                    }}
                    title="Theater mode (T)"
                    aria-label="Theater mode"
                    className={`p-1.5 rounded hover:bg-white/15 transition hidden sm:inline-flex ${
                      isTheater ? "text-red-400" : ""
                    }`}
                  >
                    <RectangleHorizontal className="w-4 h-4" />
                  </button>
                )}

                {/* Fullscreen Toggle */}
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  title={isFullscreen ? "Exit fullscreen (F)" : "Fullscreen (F)"}
                  aria-label={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
                  className="p-1.5 rounded hover:bg-white/15 transition"
                >
                  {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                </button>
              </div>
            </div>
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
                    setCurrentTime(0);
                    setWatchSeconds(0);
                    setPreviewExpired(false);
                    videoRef.current.play().catch(() => {});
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
