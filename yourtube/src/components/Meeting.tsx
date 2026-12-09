"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/router";
import { io, Socket } from "socket.io-client";
import {
  Mic,
  MicOff,
  Video as VideoIcon,
  VideoOff,
  MonitorUp,
  MonitorOff,
  Users,
  MessageSquare,
  PhoneOff,
  Copy,
  Check,
  X,
  User,
  Settings,
  Link as LinkIcon,
  Hand,
  SwitchCamera,
  Shield,
  Lock,
  Unlock,
  UserCheck,
  UserX,
  Wifi,
  WifiOff,
  Circle,
  Square,
  Paperclip,
  Send,
  Smile,
  Download,
  RefreshCw,
} from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { toast } from "sonner";
import { useUser } from "@/lib/AuthContext";

const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    { urls: "stun:stun2.l.google.com:19302" },
    {
      urls: process.env.NEXT_PUBLIC_TURN_URL || "turn:openrelay.metered.ca:80",
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || "openrelayproject",
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443",
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || "openrelayproject",
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443?transport=tcp",
      username: process.env.NEXT_PUBLIC_TURN_USERNAME || "openrelayproject",
      credential: process.env.NEXT_PUBLIC_TURN_CREDENTIAL || "openrelayproject",
    },
  ],
  iceCandidatePoolSize: 10,
};

const QUICK_EMOJIS = ["👍", "❤️", "😂", "🎉", "👏", "🔥", "✋", "👀"];

interface ParticipantInfo {
  socketId: string;
  clientId: string;
  userId?: string | null;
  name: string;
  micOn: boolean;
  camOn: boolean;
  handRaised: boolean;
  screenSharing: boolean;
  isHost: boolean;
  isCoHost: boolean;
  joinedAt: number;
}

interface ChatMessage {
  id: string;
  senderSocketId: string;
  senderName: string;
  text: string;
  file?: {
    name: string;
    type: string;
    size: number;
    dataUrl: string;
  } | null;
  timestamp: number;
}

interface RoomPermissions {
  allowScreenShare: boolean;
  allowChat: boolean;
}

type ConnectionQuality = "good" | "fair" | "poor";

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  }
  return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
}

function generateRoomId(): string {
  const raw = Math.random().toString(36).substring(2, 11);
  return raw.match(/.{1,3}/g)?.join("-") || raw;
}

function extractRoomId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return "";
  try {
    if (trimmed.includes("://") || trimmed.includes("?room=")) {
      const url = new URL(trimmed.startsWith("http") ? trimmed : `https://${trimmed}`);
      return url.searchParams.get("room") || trimmed;
    }
  } catch {
    // Fallback to raw ID
  }
  return trimmed.split("/").pop() || trimmed;
}

// Simple Modal Dialog
const Dialog = ({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  children: React.ReactNode;
}) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm">
      <div className="fixed inset-0" onClick={() => onOpenChange(false)} />
      <div className="relative z-50 grid w-full max-w-md gap-4 border border-zinc-800 bg-zinc-950 text-white p-6 shadow-2xl rounded-xl mx-4">
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          className="absolute right-4 top-4 rounded-sm opacity-70 hover:opacity-100"
        >
          <X className="h-4 w-4 text-zinc-400" />
        </button>
        {children}
      </div>
    </div>
  );
};

// Audio level detector hook for real-time speaking indicator
function useAudioSpeaking(stream: MediaStream | null, enabled: boolean): boolean {
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    if (!stream || !enabled || stream.getAudioTracks().length === 0) {
      setIsSpeaking(false);
      return;
    }

    let audioCtx: AudioContext | null = null;
    let rafId = 0;

    try {
      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioContextClass();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);

      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / data.length;
        setIsSpeaking(avg > 18);
        rafId = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      setIsSpeaking(false);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      audioCtx?.close().catch(() => {});
    };
  }, [stream, enabled]);

  return isSpeaking;
}

// Video Tile Component (local or remote)
const StreamTile = ({
  stream,
  participant,
  isSelf = false,
  mirrored = false,
  audioOutputId,
  iceState,
  onRetryIce,
}: {
  stream: MediaStream | null;
  participant: ParticipantInfo;
  isSelf?: boolean;
  mirrored?: boolean;
  audioOutputId?: string;
  iceState?: RTCIceConnectionState;
  onRetryIce?: () => void;
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const isSpeaking = useAudioSpeaking(stream, participant.micOn);
  const [, setTrackVersion] = useState(0);
  const [hasFrames, setHasFrames] = useState(false);

  useEffect(() => {
    if (!stream) return;
    const onTrackChange = () => setTrackVersion((v) => v + 1);
    stream.addEventListener("addtrack", onTrackChange);
    stream.addEventListener("removetrack", onTrackChange);
    return () => {
      stream.removeEventListener("addtrack", onTrackChange);
      stream.removeEventListener("removetrack", onTrackChange);
    };
  }, [stream]);

  const showVideo = Boolean(
    stream &&
      (participant.camOn || participant.screenSharing) &&
      stream.getVideoTracks().length > 0
  );

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream;
    }
    if (stream) {
      el.play().catch(() => {
        // Fallback if browser blocks unmuted autoplay on remote stream
        if (!isSelf && !el.muted) {
          el.muted = true;
          el.play().catch(() => {});
        }
      });
    }
    if (!isSelf && audioOutputId && typeof (el as HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> }).setSinkId === "function") {
      (el as HTMLVideoElement & { setSinkId: (id: string) => Promise<void> })
        .setSinkId(audioOutputId)
        .catch(() => {});
    }
  }, [stream, showVideo, isSelf, audioOutputId]);

  return (
    <div
      className={`relative rounded-2xl overflow-hidden bg-zinc-900 border-2 transition-all duration-200 aspect-video flex items-center justify-center ${
        isSpeaking ? "border-emerald-500 shadow-lg shadow-emerald-500/20" : "border-zinc-800"
      }`}
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={isSelf}
        onLoadedData={() => setHasFrames(true)}
        onPlaying={() => setHasFrames(true)}
        className={`w-full h-full object-cover ${mirrored && !participant.screenSharing ? "-scale-x-100" : ""} ${
          showVideo ? "block" : "hidden"
        }`}
      />

      {!isSelf && showVideo && !hasFrames && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-zinc-900/80 text-zinc-300 text-xs p-4 text-center">
          <RefreshCw className={`h-5 w-5 ${iceState === "failed" ? "text-red-400" : "animate-spin text-zinc-400"}`} />
          <span>
            {iceState === "failed"
              ? "Peer connection blocked (NAT/Firewall). TURN relay needed."
              : `Connecting video (${iceState || "negotiating"})...`}
          </span>
          {onRetryIce && (iceState === "failed" || iceState === "disconnected") && (
            <Button size="sm" variant="outline" onClick={onRetryIce} className="h-7 text-xs border-zinc-700 text-white">
              Retry Connection
            </Button>
          )}
        </div>
      )}

      {!showVideo && (
        <div className="flex flex-col items-center justify-center gap-2 text-zinc-300">
          <div className="h-20 w-20 rounded-full bg-red-600 flex items-center justify-center text-3xl font-bold text-white shadow-md">
            {participant.name ? participant.name.charAt(0).toUpperCase() : "U"}
          </div>
          <span className="text-xs text-zinc-400">Camera off</span>
        </div>
      )}

      {/* Hand Raised Badge */}
      {participant.handRaised && (
        <div className="absolute top-3 left-3 bg-amber-500 text-zinc-950 text-xs font-bold px-2.5 py-1 rounded-full flex items-center gap-1 shadow">
          <Hand className="h-3.5 w-3.5" />
          Raised Hand
        </div>
      )}

      {/* Screen Sharing Badge */}
      {participant.screenSharing && (
        <div className="absolute top-3 right-3 bg-blue-600 text-white text-[11px] font-semibold px-2.5 py-1 rounded-full flex items-center gap-1 shadow">
          <MonitorUp className="h-3 w-3" />
          Presenting
        </div>
      )}

      {/* Bottom Name & Mic/Cam Status Pill */}
      <div className="absolute bottom-3 left-3 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 flex items-center gap-2 text-xs text-white">
        <span className="font-medium truncate max-w-[140px]">
          {participant.name} {isSelf ? "(You)" : ""}
        </span>
        {participant.isHost && (
          <span className="bg-red-600/80 text-[10px] px-1.5 py-0.5 rounded font-semibold">Host</span>
        )}
        {!participant.isHost && participant.isCoHost && (
          <span className="bg-amber-600/80 text-[10px] px-1.5 py-0.5 rounded font-semibold">Co-Host</span>
        )}
        {!participant.micOn && <MicOff className="h-3.5 w-3.5 text-red-400" />}
        {!participant.camOn && !participant.screenSharing && <VideoOff className="h-3.5 w-3.5 text-zinc-400" />}
      </div>
    </div>
  );
};

export default function Meeting() {
  const router = useRouter();
  const { user } = useUser();

  // Persistent client ID per browser tab/session for seamless reconnects
  const clientIdRef = useRef<string>("");
  if (!clientIdRef.current && typeof window !== "undefined") {
    let cid = sessionStorage.getItem("yt_meeting_client_id");
    if (!cid) {
      cid = `cli_${Math.random().toString(36).slice(2, 10)}_${Date.now()}`;
      sessionStorage.setItem("yt_meeting_client_id", cid);
    }
    clientIdRef.current = cid;
  }

  // Application & Room State
  const [appState, setAppState] = useState<"prejoin" | "meeting">("prejoin");
  const [userName, setUserName] = useState("");
  const [roomInput, setRoomInput] = useState("");
  const [passcodeInput, setPasscodeInput] = useState("");
  const [maxParticipantsInput, setMaxParticipantsInput] = useState(12);
  const [roomId, setRoomId] = useState("");
  const [meetingLink, setMeetingLink] = useState("");

  // Media State
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [screenSharing, setScreenSharing] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [noiseSuppression, setNoiseSuppression] = useState(true);
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [mediaError, setMediaError] = useState("");

  // Devices State
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioIn, setSelectedAudioIn] = useState("");
  const [selectedVideoIn, setSelectedVideoIn] = useState("");
  const [selectedAudioOut, setSelectedAudioOut] = useState("");

  // Signaling & Peers State
  const socketRef = useRef<Socket | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingCandidatesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const [participants, setParticipants] = useState<ParticipantInfo[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [iceStates, setIceStates] = useState<Record<string, RTCIceConnectionState>>({});
  const [roomStartedAt, setRoomStartedAt] = useState<number>(Date.now());
  const [callDuration, setCallDuration] = useState("00:00");
  const [roomLocked, setRoomLocked] = useState(false);
  const [permissions, setPermissions] = useState<RoomPermissions>({
    allowScreenShare: true,
    allowChat: true,
  });
  const [connectionQuality, setConnectionQuality] = useState<ConnectionQuality>("good");
  const [reconnecting, setReconnecting] = useState(false);

  // Panels & Dialogs
  const [activePanel, setActivePanel] = useState<"none" | "participants" | "chat">("none");
  const [isLinkDialogOpen, setIsLinkDialogOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Chat State
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState("");
  const [unreadCount, setUnreadCount] = useState(0);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Recording State (Host-only local recording)
  const [isRecording, setIsRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  // Populate default user name from AuthContext
  useEffect(() => {
    if (user?.name && !userName) {
      setUserName(user.name);
    }
  }, [user, userName]);

  // Pre-fill room ID from URL ?room=xxx
  useEffect(() => {
    if (router.isReady && typeof router.query.room === "string" && router.query.room) {
      setRoomInput(router.query.room);
    }
  }, [router.isReady, router.query.room]);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAudioInputs(devices.filter((d) => d.kind === "audioinput"));
      setVideoInputs(devices.filter((d) => d.kind === "videoinput"));
      setAudioOutputs(devices.filter((d) => d.kind === "audiooutput"));
    } catch {
      // Ignore enumerateDevices error
    }
  }, []);

  const stopAllMedia = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current = null;
    setLocalStream(null);
    setScreenStream(null);
  }, []);

  const initMedia = useCallback(
    async (opts?: {
      audioDeviceId?: string;
      videoDeviceId?: string;
      facing?: "user" | "environment";
      lowBw?: boolean;
      noiseSupp?: boolean;
    }) => {
      try {
        setMediaError("");
        const facing = opts?.facing ?? facingMode;
        const lowBw = opts?.lowBw ?? lowBandwidth;
        const noiseSupp = opts?.noiseSupp ?? noiseSuppression;

        const videoConstraints: MediaTrackConstraints = opts?.videoDeviceId
          ? {
              deviceId: { exact: opts.videoDeviceId },
              width: { ideal: lowBw ? 640 : 1280 },
              height: { ideal: lowBw ? 360 : 720 },
            }
          : {
              facingMode: facing,
              width: { ideal: lowBw ? 640 : 1280 },
              height: { ideal: lowBw ? 360 : 720 },
            };

        const audioConstraints: MediaTrackConstraints = {
          ...(opts?.audioDeviceId ? { deviceId: { exact: opts.audioDeviceId } } : {}),
          noiseSuppression: noiseSupp,
          echoCancellation: true,
          autoGainControl: true,
        };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: audioConstraints,
        });

        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = stream;
        setLocalStream(stream);
        setMicOn(true);
        setCamOn(true);
        await refreshDevices();
        return stream;
      } catch (error: unknown) {
        const errName = (error as { name?: string })?.name || "";
        if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
          setMediaError(
            "Camera or microphone permission was denied. You can allow access in browser settings or join in listen-only mode."
          );
        } else {
          setMediaError("Unable to access camera or microphone. You can still join without media.");
        }
        setMicOn(false);
        setCamOn(false);
        return null;
      }
    },
    [facingMode, lowBandwidth, noiseSuppression, refreshDevices]
  );

  // Initialize media on mount
  useEffect(() => {
    initMedia();
    return () => {
      stopAllMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Call duration timer
  useEffect(() => {
    if (appState !== "meeting") return;
    const interval = setInterval(() => {
      setCallDuration(formatDuration(Date.now() - roomStartedAt));
    }, 1000);
    return () => clearInterval(interval);
  }, [appState, roomStartedAt]);

  // Monitor WebRTC connection quality via getStats()
  useEffect(() => {
    if (appState !== "meeting") return;
    const interval = setInterval(async () => {
      const firstPeer = Array.from(peersRef.current.values())[0];
      if (!firstPeer) {
        setConnectionQuality("good");
        return;
      }
      try {
        const stats = await firstPeer.getStats();
        let rttMs = 0;
        stats.forEach((report) => {
          if (report.type === "candidate-pair" && report.state === "succeeded" && report.currentRoundTripTime) {
            rttMs = report.currentRoundTripTime * 1000;
          }
        });
        if (rttMs > 300) setConnectionQuality("poor");
        else if (rttMs > 120) setConnectionQuality("fair");
        else setConnectionQuality("good");
      } catch {
        // Ignore stats failure
      }
    }, 4000);
    return () => clearInterval(interval);
  }, [appState]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, activePanel]);

  // Apply low-bandwidth bitrate limits to active peer senders
  const applyBandwidthToPeers = useCallback((lowBw: boolean) => {
    peersRef.current.forEach((pc) => {
      pc.getSenders().forEach((sender) => {
        if (sender.track?.kind === "video") {
          const params = sender.getParameters();
          if (!params.encodings || params.encodings.length === 0) {
            params.encodings = [{}];
          }
          params.encodings[0].maxBitrate = lowBw ? 250_000 : 1_500_000;
          params.encodings[0].scaleResolutionDownBy = lowBw ? 2 : 1;
          sender.setParameters(params).catch(() => {});
        }
      });
    });
  }, []);

  // Replace tracks on all active peer connections when switching devices / screen share
  const replaceTrackOnPeers = useCallback((newTrack: MediaStreamTrack, kind: "audio" | "video") => {
    peersRef.current.forEach((pc) => {
      const sender = pc.getSenders().find((s) => s.track?.kind === kind);
      if (sender) {
        sender.replaceTrack(newTrack).catch(() => {});
      }
    });
  }, []);

  // Create WebRTC PeerConnection for a remote socket
  const createPeerConnection = useCallback(
    (targetSocketId: string, initiator: boolean) => {
      if (peersRef.current.has(targetSocketId)) {
        return peersRef.current.get(targetSocketId)!;
      }

      const pc = new RTCPeerConnection(ICE_SERVERS);
      peersRef.current.set(targetSocketId, pc);

      // Add local tracks (prefer screen share video track if currently presenting)
      const activeStream = localStreamRef.current;
      const activeScreen = screenStreamRef.current;

      const audioTracks = activeStream ? activeStream.getAudioTracks() : [];
      if (audioTracks.length > 0) {
        audioTracks.forEach((track) => pc.addTrack(track, activeStream!));
      } else {
        pc.addTransceiver("audio", { direction: "recvonly" });
      }

      const videoTrack = activeScreen?.getVideoTracks()[0] || activeStream?.getVideoTracks()[0];
      if (videoTrack) {
        pc.addTrack(videoTrack, activeScreen || activeStream!);
      } else {
        pc.addTransceiver("video", { direction: "recvonly" });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socketRef.current?.emit("webrtc-ice-candidate", {
            targetSocketId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        setRemoteStreams((prev) => {
          const incomingStream = event.streams && event.streams[0];
          if (incomingStream) {
            return {
              ...prev,
              [targetSocketId]: new MediaStream(incomingStream.getTracks()),
            };
          }
          const existing = prev[targetSocketId];
          const tracks = existing ? [...existing.getTracks()] : [];
          if (!tracks.some((t) => t.id === event.track.id)) {
            tracks.push(event.track);
          }
          return {
            ...prev,
            [targetSocketId]: new MediaStream(tracks),
          };
        });
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        setIceStates((prev) => ({ ...prev, [targetSocketId]: state }));
        if (state === "failed") {
          pc.restartIce();
        }
      };

      if (initiator) {
        pc.createOffer()
          .then((offer) => pc.setLocalDescription(offer))
          .then(() => {
            if (pc.localDescription) {
              socketRef.current?.emit("webrtc-offer", {
                targetSocketId,
                offer: pc.localDescription,
              });
            }
          })
          .catch(() => {});
      }

      return pc;
    },
    []
  );

  const cleanupPeer = useCallback((targetSocketId: string) => {
    const pc = peersRef.current.get(targetSocketId);
    if (pc) {
      pc.close();
      peersRef.current.delete(targetSocketId);
    }
    pendingCandidatesRef.current.delete(targetSocketId);
    setRemoteStreams((prev) => {
      const next = { ...prev };
      delete next[targetSocketId];
      return next;
    });
  }, []);

  const cleanupMeetingConnections = useCallback(() => {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    pendingCandidatesRef.current.clear();
    setRemoteStreams({});
    setParticipants([]);
    socketRef.current?.disconnect();
    socketRef.current = null;
  }, []);

  const handleLeaveMeeting = useCallback(
    (notifyServer = true) => {
      if (isRecording && mediaRecorderRef.current) {
        mediaRecorderRef.current.stop();
        setIsRecording(false);
      }
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
        screenStreamRef.current = null;
        setScreenStream(null);
        setScreenSharing(false);
      }
      if (notifyServer) {
        socketRef.current?.emit("leave-room");
      }
      cleanupMeetingConnections();
      if (typeof window !== "undefined") {
        sessionStorage.removeItem("yt_active_meeting");
      }
      setAppState("prejoin");
      setIsLinkDialogOpen(false);
      setActivePanel("none");
      setMessages([]);
      setHandRaised(false);
    },
    [cleanupMeetingConnections, isRecording]
  );

  const connectAndJoinRoom = useCallback(
    (targetRoomId: string, displayName: string, passcode: string) => {
      cleanupMeetingConnections();

      const socket = io(BACKEND_URL, {
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: 10,
        reconnectionDelay: 1000,
      });
      socketRef.current = socket;

      const emitJoin = () => {
        socket.emit("join-room", {
          roomId: targetRoomId,
          name: displayName || user?.name || "Guest",
          userId: user?._id || null,
          clientId: clientIdRef.current,
          passcode,
          maxParticipants: maxParticipantsInput,
          micOn,
          camOn,
        });
      };

      socket.on("connect", () => {
        setReconnecting(false);
        emitJoin();
      });

      socket.on("disconnect", () => {
        setReconnecting(true);
      });

      socket.on("join-error", ({ message }: { message: string }) => {
        toast.error(message || "Unable to join meeting.");
        cleanupMeetingConnections();
        setAppState("prejoin");
      });

      socket.on("room-joined", (data) => {
        setRoomId(data.roomId);
        setRoomStartedAt(data.startedAt || Date.now());
        setRoomLocked(Boolean(data.locked));
        setPermissions(data.permissions || { allowScreenShare: true, allowChat: true });
        setParticipants(data.participants || []);
        setAppState("meeting");

        const shareUrl =
          typeof window !== "undefined"
            ? `${window.location.origin}/meeting?room=${data.roomId}`
            : `/meeting?room=${data.roomId}`;
        setMeetingLink(shareUrl);

        if (typeof window !== "undefined") {
          sessionStorage.setItem(
            "yt_active_meeting",
            JSON.stringify({ roomId: data.roomId, name: displayName, passcode })
          );
          router.replace(`/meeting?room=${data.roomId}`, undefined, { shallow: true });
        }

        // Initiate WebRTC offers to existing peers
        (data.participants || []).forEach((p: ParticipantInfo) => {
          if (p.socketId !== socket.id) {
            createPeerConnection(p.socketId, true);
          }
        });

        if ((data.participants || []).length === 1) {
          setIsLinkDialogOpen(true);
        }
      });

      socket.on("participant-joined", (p: ParticipantInfo) => {
        setParticipants((prev) => {
          if (prev.some((x) => x.socketId === p.socketId)) return prev;
          return [...prev, p];
        });
        toast.info(`${p.name} joined the call`);
      });

      socket.on("participant-updated", (updated: ParticipantInfo) => {
        setParticipants((prev) => prev.map((p) => (p.socketId === updated.socketId ? updated : p)));
      });

      socket.on("participant-left", ({ socketId }: { socketId: string }) => {
        cleanupPeer(socketId);
        setParticipants((prev) => prev.filter((p) => p.socketId !== socketId));
      });

      const flushPendingCandidates = async (peerId: string, pc: RTCPeerConnection) => {
        const queued = pendingCandidatesRef.current.get(peerId) || [];
        pendingCandidatesRef.current.delete(peerId);
        for (const cand of queued) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } catch {
            // Ignore stale candidate
          }
        }
      };

      socket.on("webrtc-offer", async ({ fromSocketId, offer }) => {
        const pc = createPeerConnection(fromSocketId, false);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(offer));
          await flushPendingCandidates(fromSocketId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("webrtc-answer", {
            targetSocketId: fromSocketId,
            answer: pc.localDescription,
          });
        } catch {
          // Ignore negotiation race
        }
      });

      socket.on("webrtc-answer", async ({ fromSocketId, answer }) => {
        const pc = peersRef.current.get(fromSocketId);
        if (!pc) return;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(answer));
          await flushPendingCandidates(fromSocketId, pc);
        } catch {
          // Ignore
        }
      });

      socket.on("webrtc-ice-candidate", async ({ fromSocketId, candidate }) => {
        if (!candidate) return;
        const pc = peersRef.current.get(fromSocketId);
        if (!pc || !pc.remoteDescription) {
          const list = pendingCandidatesRef.current.get(fromSocketId) || [];
          list.push(candidate);
          pendingCandidatesRef.current.set(fromSocketId, list);
          return;
        }
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore
        }
      });

      socket.on("chat-message", (msg: ChatMessage) => {
        setMessages((prev) => [...prev, msg]);
        setActivePanel((current) => {
          if (current !== "chat") {
            setUnreadCount((u) => u + 1);
          }
          return current;
        });
      });

      socket.on("room-settings-updated", ({ locked, permissions: perms }) => {
        setRoomLocked(Boolean(locked));
        if (perms) setPermissions(perms);
      });

      socket.on("force-mute", ({ by }: { by: string }) => {
        if (localStreamRef.current) {
          localStreamRef.current.getAudioTracks().forEach((t) => {
            t.enabled = false;
          });
        }
        setMicOn(false);
        toast.warning(`You were muted by ${by}`);
      });

      socket.on("kicked", ({ by }: { by: string }) => {
        toast.error(`You were removed from the meeting by ${by}.`);
        handleLeaveMeeting(false);
      });

      socket.on("meeting-ended", ({ by }: { by: string }) => {
        toast.info(`Meeting was ended by ${by}.`);
        handleLeaveMeeting(false);
      });

      socket.on("action-error", ({ message }: { message: string }) => {
        toast.error(message);
      });
    },
    [
      camOn,
      cleanupMeetingConnections,
      cleanupPeer,
      createPeerConnection,
      handleLeaveMeeting,
      maxParticipantsInput,
      micOn,
      router,
      user?._id,
      user?.name,
    ]
  );

  // Auto-reconnect on browser refresh if active meeting in sessionStorage
  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = sessionStorage.getItem("yt_active_meeting");
    if (saved && appState === "prejoin") {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.roomId) {
          setUserName(parsed.name || user?.name || "Guest");
          setPasscodeInput(parsed.passcode || "");
          connectAndJoinRoom(parsed.roomId, parsed.name || user?.name || "Guest", parsed.passcode || "");
        }
      } catch {
        sessionStorage.removeItem("yt_active_meeting");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleJoinMeeting = () => {
    const resolvedRoom = extractRoomId(roomInput) || generateRoomId();
    const resolvedName = userName.trim() || user?.name || "Guest";
    setUserName(resolvedName);
    connectAndJoinRoom(resolvedRoom, resolvedName, passcodeInput.trim());
  };

  const toggleMic = () => {
    let next = !micOn;
    if (localStreamRef.current) {
      const audioTrack = localStreamRef.current.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = next;
        next = audioTrack.enabled;
      }
    }
    setMicOn(next);
    socketRef.current?.emit("media-state-change", { micOn: next });
  };

  const toggleCam = async () => {
    if (localStreamRef.current) {
      const videoTrack = localStreamRef.current.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.enabled = !videoTrack.enabled;
        const next = videoTrack.enabled;
        setCamOn(next);
        socketRef.current?.emit("media-state-change", { camOn: next });
        return;
      }
    }
    const stream = await initMedia();
    if (stream) {
      const track = stream.getVideoTracks()[0];
      if (track) replaceTrackOnPeers(track, "video");
      socketRef.current?.emit("media-state-change", { camOn: true });
    }
  };

  const switchCamera = async () => {
    const nextFacing = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextFacing);
    const stream = await initMedia({ facing: nextFacing });
    if (stream) {
      const vTrack = stream.getVideoTracks()[0];
      const aTrack = stream.getAudioTracks()[0];
      if (vTrack && !screenSharing) replaceTrackOnPeers(vTrack, "video");
      if (aTrack) replaceTrackOnPeers(aTrack, "audio");
      toast.success(`Switched to ${nextFacing === "user" ? "front" : "rear"} camera`);
    }
  };

  const stopScreenShare = useCallback(() => {
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current = null;
    setScreenStream(null);
    setScreenSharing(false);
    const camTrack = localStreamRef.current?.getVideoTracks()[0];
    if (camTrack) {
      replaceTrackOnPeers(camTrack, "video");
    }
    socketRef.current?.emit("media-state-change", { screenSharing: false });
  }, [replaceTrackOnPeers]);

  const toggleScreenShare = async () => {
    const selfParticipant = participants.find((p) => p.socketId === socketRef.current?.id);
    const isMod = Boolean(selfParticipant?.isHost || selfParticipant?.isCoHost);
    if (!permissions.allowScreenShare && !isMod) {
      toast.error("Screen sharing is currently disabled by the host.");
      return;
    }

    if (screenSharing) {
      stopScreenShare();
      return;
    }

    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const displayTrack = display.getVideoTracks()[0];
      displayTrack.onended = () => stopScreenShare();

      screenStreamRef.current = display;
      setScreenStream(display);
      setScreenSharing(true);
      replaceTrackOnPeers(displayTrack, "video");
      socketRef.current?.emit("media-state-change", { screenSharing: true });
    } catch {
      // User cancelled screen share prompt
    }
  };

  const toggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    socketRef.current?.emit("toggle-hand", { handRaised: next });
  };

  const handleToggleRecording = () => {
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    const streamToRecord = screenStreamRef.current || localStreamRef.current;
    if (!streamToRecord) {
      toast.error("No active media stream available to record.");
      return;
    }

    try {
      recordedChunksRef.current = [];
      const recorder = new MediaRecorder(streamToRecord, { mimeType: "video/webm" });
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `meeting-${roomId || "recording"}-${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        toast.success("Recording saved locally.");
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setIsRecording(true);
      toast.success("Call recording started (local host copy).");
    } catch {
      toast.error("Recording is not supported in this browser.");
    }
  };

  const sendChatMessage = () => {
    if (!chatText.trim()) return;
    socketRef.current?.emit("chat-message", { text: chatText.trim() });
    setChatText("");
    setShowEmojiPicker(false);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("File size must be under 2 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      socketRef.current?.emit("chat-message", {
        text: "",
        file: {
          name: file.name,
          type: file.type,
          size: file.size,
          dataUrl: String(reader.result || ""),
        },
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const copyLink = () => {
    navigator.clipboard.writeText(meetingLink);
    setCopied(true);
    toast.success("Meeting link copied!");
    setTimeout(() => setCopied(false), 2000);
  };

  const selfSocketId = socketRef.current?.id;
  const selfParticipant: ParticipantInfo = participants.find((p) => p.socketId === selfSocketId) || {
    socketId: selfSocketId || "local",
    clientId: clientIdRef.current,
    name: userName || "You",
    micOn,
    camOn,
    handRaised,
    screenSharing,
    isHost: true,
    isCoHost: false,
    joinedAt: Date.now(),
  };

  const isModerator = selfParticipant.isHost || selfParticipant.isCoHost;
  const remoteParticipants = participants.filter((p) => p.socketId !== selfSocketId);

  const renderPrejoin = () => (
    <div className="min-h-screen bg-zinc-100 text-zinc-900 flex items-center justify-center p-4 md:p-8 font-sans">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        {/* Left Side: Video Preview */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          <div className="relative aspect-video bg-zinc-900 rounded-2xl overflow-hidden border border-zinc-200 shadow-xl flex items-center justify-center">
            {camOn && localStream ? (
              <StreamTile
                stream={localStream}
                participant={{ ...selfParticipant, name: userName || "You" }}
                isSelf
                mirrored
              />
            ) : (
              <div className="flex flex-col items-center gap-4 text-zinc-400">
                <div className="h-24 w-24 rounded-full bg-zinc-800 flex items-center justify-center">
                  <User className="h-12 w-12 text-zinc-400" />
                </div>
                <span className="text-sm font-medium">Camera is off</span>
              </div>
            )}

            {/* Prejoin Media Controls */}
            <div className="absolute bottom-5 left-0 right-0 flex justify-center gap-3 z-10">
              <Button
                variant={micOn ? "secondary" : "destructive"}
                size="icon"
                onClick={toggleMic}
                className={`h-11 w-11 rounded-full shadow-md ${
                  micOn ? "bg-white/90 text-zinc-900 hover:bg-white" : "bg-red-600 text-white hover:bg-red-500"
                }`}
              >
                {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
              </Button>
              <Button
                variant={camOn ? "secondary" : "destructive"}
                size="icon"
                onClick={toggleCam}
                className={`h-11 w-11 rounded-full shadow-md ${
                  camOn ? "bg-white/90 text-zinc-900 hover:bg-white" : "bg-red-600 text-white hover:bg-red-500"
                }`}
              >
                {camOn ? <VideoIcon className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
              </Button>
              <Button
                variant="secondary"
                size="icon"
                onClick={switchCamera}
                title="Switch camera"
                className="h-11 w-11 rounded-full bg-white/90 text-zinc-900 hover:bg-white shadow-md"
              >
                <SwitchCamera className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {mediaError && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-xs flex items-center justify-between gap-3">
              <span>{mediaError}</span>
              <Button size="sm" variant="outline" onClick={() => initMedia()} className="shrink-0 h-7 text-xs">
                <RefreshCw className="h-3 w-3 mr-1" /> Retry
              </Button>
            </div>
          )}
        </div>

        {/* Right Side: Join / Create Settings */}
        <div className="lg:col-span-4 flex flex-col gap-5 bg-white p-6 md:p-8 rounded-2xl border border-zinc-200 shadow-lg">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 mb-1">Video Meeting</h1>
            <p className="text-zinc-500 text-xs flex items-center gap-1.5">
              <Shield className="h-3.5 w-3.5 text-emerald-600" />
              Encrypted WebRTC audio & video
            </p>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="name" className="text-xs font-semibold text-zinc-700">
                Your Name
              </label>
              <Input
                id="name"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Enter your display name"
                className="bg-zinc-50 border-zinc-200 h-10 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="room" className="text-xs font-semibold text-zinc-700">
                Room ID or Link (leave blank to create new)
              </label>
              <Input
                id="room"
                value={roomInput}
                onChange={(e) => setRoomInput(e.target.value)}
                placeholder="e.g. abc-def-ghi"
                className="bg-zinc-50 border-zinc-200 h-10 text-sm font-mono"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label htmlFor="passcode" className="text-xs font-semibold text-zinc-700">
                  Passcode (optional)
                </label>
                <Input
                  id="passcode"
                  type="password"
                  value={passcodeInput}
                  onChange={(e) => setPasscodeInput(e.target.value)}
                  placeholder="Optional"
                  className="bg-zinc-50 border-zinc-200 h-9 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="maxp" className="text-xs font-semibold text-zinc-700">
                  Max Limit
                </label>
                <Input
                  id="maxp"
                  type="number"
                  min={2}
                  max={50}
                  value={maxParticipantsInput}
                  onChange={(e) => setMaxParticipantsInput(Number(e.target.value) || 12)}
                  className="bg-zinc-50 border-zinc-200 h-9 text-sm"
                />
              </div>
            </div>
          </div>

          <Button
            onClick={handleJoinMeeting}
            size="lg"
            className="w-full h-11 text-sm font-semibold bg-red-600 text-white hover:bg-red-700"
          >
            {roomInput.trim() ? "Join Meeting" : "Start New Meeting"}
          </Button>
        </div>
      </div>
    </div>
  );

  const renderMeeting = () => {
    const totalTiles = 1 + remoteParticipants.length;
    const gridCols =
      totalTiles === 1
        ? "grid-cols-1 max-w-4xl mx-auto"
        : totalTiles === 2
        ? "grid-cols-1 md:grid-cols-2"
        : totalTiles <= 4
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

    return (
      <div className="h-screen w-full bg-zinc-950 text-white flex flex-col font-sans overflow-hidden">
        {/* Top Bar */}
        <header className="h-14 flex items-center justify-between px-4 md:px-6 border-b border-zinc-800 bg-zinc-950/90 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsLinkDialogOpen(true)}
              className="bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 px-3 py-1.5 rounded-lg text-xs font-mono flex items-center gap-2"
            >
              <LinkIcon className="h-3.5 w-3.5 text-red-400" />
              <span>{roomId}</span>
            </button>

            <span className="text-xs font-mono text-zinc-300 bg-zinc-900 px-2.5 py-1 rounded-md border border-zinc-800">
              {callDuration}
            </span>

            {roomLocked && (
              <span className="text-[11px] font-semibold bg-amber-500/20 text-amber-400 px-2 py-0.5 rounded flex items-center gap-1">
                <Lock className="h-3 w-3" /> Locked
              </span>
            )}

            {isRecording && (
              <span className="text-[11px] font-semibold bg-red-600/25 text-red-400 px-2 py-0.5 rounded flex items-center gap-1 animate-pulse">
                <Circle className="h-2.5 w-2.5 fill-red-500" /> REC
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            {reconnecting && (
              <span className="text-amber-400 flex items-center gap-1">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Reconnecting...
              </span>
            )}

            <div
              title={`Connection quality: ${connectionQuality}`}
              className={`flex items-center gap-1 px-2 py-1 rounded bg-zinc-900 border border-zinc-800 ${
                connectionQuality === "good"
                  ? "text-emerald-400"
                  : connectionQuality === "fair"
                  ? "text-amber-400"
                  : "text-red-400"
              }`}
            >
              {connectionQuality === "poor" ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline capitalize">{connectionQuality}</span>
            </div>

            <div className="hidden md:flex items-center gap-1 text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded">
              <Shield className="h-3.5 w-3.5" />
              <span>Encrypted</span>
            </div>
          </div>
        </header>

        {/* Main Content: Video Grid + Optional Side Panel */}
        <div className="flex-1 flex overflow-hidden">
          <main className="flex-1 p-4 overflow-y-auto flex items-center justify-center">
            <div className={`w-full grid gap-4 ${gridCols}`}>
              <StreamTile
                stream={screenSharing && screenStream ? screenStream : localStream}
                participant={selfParticipant}
                isSelf
                mirrored={!screenSharing && facingMode === "user"}
              />

              {remoteParticipants.map((p) => (
                <StreamTile
                  key={p.socketId}
                  stream={remoteStreams[p.socketId] || null}
                  participant={p}
                  audioOutputId={selectedAudioOut}
                  iceState={iceStates[p.socketId]}
                  onRetryIce={() => {
                    const pc = peersRef.current.get(p.socketId);
                    if (pc) {
                      pc.restartIce();
                    }
                  }}
                />
              ))}
            </div>
          </main>

          {/* Side Panel: Participants & Host Moderation OR Chat */}
          {activePanel !== "none" && (
            <aside className="w-80 sm:w-96 bg-zinc-900 border-l border-zinc-800 flex flex-col shrink-0">
              <div className="h-12 px-4 border-b border-zinc-800 flex items-center justify-between">
                <h2 className="text-sm font-semibold">
                  {activePanel === "participants" ? `Participants (${participants.length})` : "In-Call Chat"}
                </h2>
                <button
                  type="button"
                  onClick={() => setActivePanel("none")}
                  className="p-1 rounded hover:bg-zinc-800 text-zinc-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {activePanel === "participants" && (
                <div className="flex-1 overflow-y-auto p-3 space-y-3">
                  {/* Host / Co-Host Room Controls */}
                  {isModerator && (
                    <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
                      <div className="font-semibold text-zinc-300 uppercase text-[10px]">Moderation Controls</div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => socketRef.current?.emit("moderate-lock", { locked: !roomLocked })}
                          className="h-7 text-xs border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800"
                        >
                          {roomLocked ? <Unlock className="h-3 w-3 mr-1" /> : <Lock className="h-3 w-3 mr-1" />}
                          {roomLocked ? "Unlock Room" : "Lock Room"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            socketRef.current?.emit("moderate-permissions", {
                              allowScreenShare: !permissions.allowScreenShare,
                            })
                          }
                          className="h-7 text-xs border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800"
                        >
                          {permissions.allowScreenShare ? "Disable Screen Share" : "Allow Screen Share"}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            socketRef.current?.emit("moderate-permissions", {
                              allowChat: !permissions.allowChat,
                            })
                          }
                          className="h-7 text-xs border-zinc-700 bg-zinc-900 text-white hover:bg-zinc-800"
                        >
                          {permissions.allowChat ? "Disable Chat" : "Allow Chat"}
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Participant List */}
                  <div className="space-y-2">
                    {participants.map((p) => (
                      <div
                        key={p.socketId}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950/70 border border-zinc-800 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-white truncate flex items-center gap-1.5">
                            <span>
                              {p.name} {p.socketId === selfSocketId ? "(You)" : ""}
                            </span>
                            {p.isHost && <span className="text-[10px] bg-red-600 px-1.5 rounded">Host</span>}
                            {!p.isHost && p.isCoHost && (
                              <span className="text-[10px] bg-amber-600 px-1.5 rounded">Co-Host</span>
                            )}
                            {p.handRaised && <Hand className="h-3.5 w-3.5 text-amber-400" />}
                          </div>
                          <div className="text-[11px] text-zinc-400 flex items-center gap-2 mt-0.5">
                            <span>{p.micOn ? "Mic On" : "Muted"}</span>
                            <span>•</span>
                            <span>{p.camOn ? "Cam On" : "Cam Off"}</span>
                          </div>
                        </div>

                        {isModerator && p.socketId !== selfSocketId && !p.isHost && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              title="Mute participant"
                              onClick={() =>
                                socketRef.current?.emit("moderate-mute", { targetSocketId: p.socketId })
                              }
                              className="p-1.5 rounded hover:bg-zinc-800 text-zinc-300"
                            >
                              <MicOff className="h-3.5 w-3.5" />
                            </button>
                            {selfParticipant.isHost && (
                              <button
                                type="button"
                                title={p.isCoHost ? "Remove Co-Host" : "Make Co-Host"}
                                onClick={() =>
                                  socketRef.current?.emit("moderate-cohost", {
                                    targetSocketId: p.socketId,
                                    makeCoHost: !p.isCoHost,
                                  })
                                }
                                className={`p-1.5 rounded hover:bg-zinc-800 ${
                                  p.isCoHost ? "text-amber-400" : "text-zinc-300"
                                }`}
                              >
                                <UserCheck className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              title="Remove from meeting"
                              onClick={() =>
                                socketRef.current?.emit("moderate-kick", { targetSocketId: p.socketId })
                              }
                              className="p-1.5 rounded hover:bg-red-900/50 text-red-400"
                            >
                              <UserX className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activePanel === "chat" && (
                <>
                  <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
                    {messages.length === 0 && (
                      <p className="text-zinc-500 text-center mt-8">No messages yet. Say hello!</p>
                    )}
                    {messages.map((m) => (
                      <div key={m.id} className="space-y-1 bg-zinc-950 p-2.5 rounded-lg border border-zinc-800">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-semibold text-red-400">{m.senderName}</span>
                          <span className="text-zinc-500">
                            {new Date(m.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                          </span>
                        </div>
                        {m.text && <p className="text-zinc-200 break-words whitespace-pre-wrap">{m.text}</p>}
                        {m.file && (
                          <div className="mt-1.5">
                            {m.file.type.startsWith("image/") ? (
                              <img
                                src={m.file.dataUrl}
                                alt={m.file.name}
                                className="max-h-40 rounded border border-zinc-800 object-contain"
                              />
                            ) : null}
                            <a
                              href={m.file.dataUrl}
                              download={m.file.name}
                              className="mt-1 inline-flex items-center gap-1.5 text-blue-400 hover:underline"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>{m.file.name}</span>
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Chat Input */}
                  <div className="p-3 border-t border-zinc-800 space-y-2">
                    {showEmojiPicker && (
                      <div className="flex flex-wrap gap-1.5 p-2 bg-zinc-950 rounded-lg border border-zinc-800">
                        {QUICK_EMOJIS.map((em) => (
                          <button
                            key={em}
                            type="button"
                            onClick={() => setChatText((t) => `${t}${em}`)}
                            className="text-base hover:scale-125 transition"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={handleFileUpload}
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmojiPicker((v) => !v)}
                        title="Emojis"
                        className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-400"
                      >
                        <Smile className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Share file (max 2MB)"
                        className="p-2 rounded-lg hover:bg-zinc-800 text-zinc-400"
                      >
                        <Paperclip className="h-4 w-4" />
                      </button>
                      <Input
                        value={chatText}
                        onChange={(e) => setChatText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") sendChatMessage();
                        }}
                        disabled={!permissions.allowChat && !isModerator}
                        placeholder={
                          !permissions.allowChat && !isModerator ? "Chat disabled by host" : "Send a message..."
                        }
                        className="h-9 bg-zinc-950 border-zinc-700 text-xs text-white"
                      />
                      <Button
                        size="icon"
                        onClick={sendChatMessage}
                        disabled={!permissions.allowChat && !isModerator}
                        className="h-9 w-9 bg-red-600 hover:bg-red-700 shrink-0"
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </aside>
          )}
        </div>

        {/* Bottom Control Bar */}
        <footer className="h-20 bg-zinc-900 border-t border-zinc-800 flex items-center justify-center px-3 sm:px-6 shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
            <Button
              variant={micOn ? "secondary" : "destructive"}
              size="icon"
              onClick={toggleMic}
              title={micOn ? "Mute" : "Unmute"}
              className={`h-11 w-11 rounded-full ${
                micOn ? "bg-zinc-800 text-white hover:bg-zinc-700" : "bg-red-600 text-white hover:bg-red-500"
              }`}
            >
              {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
            </Button>

            <Button
              variant={camOn ? "secondary" : "destructive"}
              size="icon"
              onClick={toggleCam}
              title={camOn ? "Turn off camera" : "Turn on camera"}
              className={`h-11 w-11 rounded-full ${
                camOn ? "bg-zinc-800 text-white hover:bg-zinc-700" : "bg-red-600 text-white hover:bg-red-500"
              }`}
            >
              {camOn ? <VideoIcon className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={switchCamera}
              title="Switch front/rear camera"
              className="h-11 w-11 rounded-full bg-zinc-800 text-white hover:bg-zinc-700"
            >
              <SwitchCamera className="h-5 w-5" />
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={toggleScreenShare}
              title={screenSharing ? "Stop sharing" : "Share screen"}
              className={`h-11 w-11 rounded-full ${
                screenSharing ? "bg-blue-600 text-white hover:bg-blue-500" : "bg-zinc-800 text-white hover:bg-zinc-700"
              }`}
            >
              {screenSharing ? <MonitorOff className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={toggleHand}
              title={handRaised ? "Lower hand" : "Raise hand"}
              className={`h-11 w-11 rounded-full ${
                handRaised ? "bg-amber-500 text-zinc-950 hover:bg-amber-400" : "bg-zinc-800 text-white hover:bg-zinc-700"
              }`}
            >
              <Hand className="h-5 w-5" />
            </Button>

            {selfParticipant.isHost && (
              <Button
                variant="secondary"
                size="icon"
                onClick={handleToggleRecording}
                title={isRecording ? "Stop local recording" : "Record call locally (host only)"}
                className={`h-11 w-11 rounded-full ${
                  isRecording ? "bg-red-600 text-white hover:bg-red-500" : "bg-zinc-800 text-white hover:bg-zinc-700"
                }`}
              >
                {isRecording ? <Square className="h-4 w-4 fill-white" /> : <Circle className="h-4 w-4 fill-red-500 text-red-500" />}
              </Button>
            )}

            <Button
              variant="secondary"
              size="icon"
              onClick={() => setActivePanel((p) => (p === "participants" ? "none" : "participants"))}
              title="Participants"
              className={`h-11 w-11 rounded-full relative ${
                activePanel === "participants"
                  ? "bg-red-600 text-white"
                  : "bg-zinc-800 text-white hover:bg-zinc-700"
              }`}
            >
              <Users className="h-5 w-5" />
              <span className="absolute -top-1 -right-1 bg-zinc-700 text-[10px] font-bold px-1.5 rounded-full">
                {participants.length}
              </span>
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={() => {
                setActivePanel((p) => (p === "chat" ? "none" : "chat"));
                setUnreadCount(0);
              }}
              title="Chat"
              className={`h-11 w-11 rounded-full relative ${
                activePanel === "chat" ? "bg-red-600 text-white" : "bg-zinc-800 text-white hover:bg-zinc-700"
              }`}
            >
              <MessageSquare className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-600 text-[10px] font-bold px-1.5 rounded-full">
                  {unreadCount}
                </span>
              )}
            </Button>

            <Button
              variant="secondary"
              size="icon"
              onClick={() => setIsSettingsOpen(true)}
              title="Audio, Video & Bandwidth Settings"
              className="h-11 w-11 rounded-full bg-zinc-800 text-white hover:bg-zinc-700"
            >
              <Settings className="h-5 w-5" />
            </Button>

            <Button
              variant="destructive"
              onClick={() => handleLeaveMeeting(true)}
              className="h-11 rounded-full px-5 font-semibold"
            >
              <PhoneOff className="h-4 w-4 mr-1.5" />
              Leave
            </Button>

            {selfParticipant.isHost && (
              <Button
                variant="destructive"
                onClick={() => {
                  socketRef.current?.emit("end-meeting");
                  handleLeaveMeeting(false);
                }}
                className="h-11 rounded-full px-4 font-semibold bg-red-800 hover:bg-red-700 hidden md:inline-flex"
              >
                End All
              </Button>
            )}
          </div>
        </footer>

        {/* Share Meeting Link Dialog */}
        <Dialog open={isLinkDialogOpen} onOpenChange={setIsLinkDialogOpen}>
          <div className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold">Share Meeting Link</h2>
              <p className="text-xs text-zinc-400">
                Anyone with this link or room ID <strong className="text-white font-mono">{roomId}</strong> can join.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-700 rounded-lg p-2 pl-3">
              <span className="flex-1 text-xs text-zinc-200 truncate font-mono">{meetingLink}</span>
              <Button size="icon" variant="secondary" onClick={copyLink} className="h-8 w-8 shrink-0">
                {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </Dialog>

        {/* Device & Quality Settings Dialog */}
        <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
          <div className="space-y-4 text-xs">
            <h2 className="text-lg font-semibold">Device & Network Settings</h2>

            <div className="space-y-1">
              <label className="font-semibold text-zinc-300">Microphone</label>
              <select
                value={selectedAudioIn}
                onChange={async (e) => {
                  const id = e.target.value;
                  setSelectedAudioIn(id);
                  const stream = await initMedia({ audioDeviceId: id, videoDeviceId: selectedVideoIn });
                  const track = stream?.getAudioTracks()[0];
                  if (track) replaceTrackOnPeers(track, "audio");
                }}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-md p-2 text-white"
              >
                <option value="">Default Microphone</option>
                {audioInputs.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Mic ${d.deviceId.slice(0, 6)}`}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-zinc-300">Camera</label>
              <select
                value={selectedVideoIn}
                onChange={async (e) => {
                  const id = e.target.value;
                  setSelectedVideoIn(id);
                  const stream = await initMedia({ audioDeviceId: selectedAudioIn, videoDeviceId: id });
                  const track = stream?.getVideoTracks()[0];
                  if (track && !screenSharing) replaceTrackOnPeers(track, "video");
                }}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-md p-2 text-white"
              >
                <option value="">Default Camera</option>
                {videoInputs.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label || `Camera ${d.deviceId.slice(0, 6)}`}
                  </option>
                ))}
              </select>
            </div>

            {audioOutputs.length > 0 && (
              <div className="space-y-1">
                <label className="font-semibold text-zinc-300">Speaker</label>
                <select
                  value={selectedAudioOut}
                  onChange={(e) => setSelectedAudioOut(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-700 rounded-md p-2 text-white"
                >
                  <option value="">Default Speaker</option>
                  {audioOutputs.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.label || `Speaker ${d.deviceId.slice(0, 6)}`}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
              <span>Background Noise Suppression</span>
              <input
                type="checkbox"
                checked={noiseSuppression}
                onChange={async (e) => {
                  const next = e.target.checked;
                  setNoiseSuppression(next);
                  const stream = await initMedia({ noiseSupp: next });
                  const track = stream?.getAudioTracks()[0];
                  if (track) replaceTrackOnPeers(track, "audio");
                }}
              />
            </div>

            <div className="flex items-center justify-between">
              <span>Low-Bandwidth Mode (360p / 250kbps)</span>
              <input
                type="checkbox"
                checked={lowBandwidth}
                onChange={(e) => {
                  const next = e.target.checked;
                  setLowBandwidth(next);
                  applyBandwidthToPeers(next);
                  toast.info(next ? "Low-bandwidth mode enabled" : "HD mode enabled");
                }}
              />
            </div>
          </div>
        </Dialog>
      </div>
    );
  };

  return appState === "prejoin" ? renderPrejoin() : renderMeeting();
}
