import { Server } from "socket.io";

/**
 * In-memory room store for WebRTC signaling, moderation, and chat.
 * Map<roomId, RoomState>
 */
const rooms = new Map();

function serializeRoom(room) {
  return {
    roomId: room.roomId,
    startedAt: room.startedAt,
    hostClientId: room.hostClientId,
    coHosts: Array.from(room.coHosts),
    locked: room.locked,
    hasPasscode: Boolean(room.passcode),
    maxParticipants: room.maxParticipants,
    permissions: room.permissions,
    participants: Array.from(room.participants.values()),
  };
}

function isModerator(room, participant) {
  if (!room || !participant) return false;
  return participant.clientId === room.hostClientId || room.coHosts.has(participant.clientId);
}

export function initMeetingSocket(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: "*",
      methods: ["GET", "POST"],
    },
    maxHttpBufferSize: 5 * 1024 * 1024, // 5MB to support small in-call file sharing
  });

  io.on("connection", (socket) => {
    let currentRoomId = null;

    socket.on("join-room", (payload = {}) => {
      const {
        roomId,
        name = "Guest",
        userId = null,
        clientId,
        passcode = "",
        maxParticipants = 12,
        micOn = true,
        camOn = true,
      } = payload;

      if (!roomId || !clientId) {
        socket.emit("join-error", {
          code: "INVALID_REQUEST",
          message: "Room ID and client ID are required.",
        });
        return;
      }

      let room = rooms.get(roomId);

      if (!room) {
        room = {
          roomId,
          startedAt: Date.now(),
          hostClientId: clientId,
          coHosts: new Set(),
          locked: false,
          passcode: passcode ? String(passcode).trim() : "",
          maxParticipants: Math.max(2, Math.min(50, Number(maxParticipants) || 12)),
          permissions: {
            allowScreenShare: true,
            allowChat: true,
          },
          participants: new Map(),
        };
        rooms.set(roomId, room);
      } else {
        // Check if this clientId is already in the room (e.g., browser refresh / reconnect)
        for (const [oldSocketId, p] of room.participants.entries()) {
          if (p.clientId === clientId) {
            room.participants.delete(oldSocketId);
            socket.to(roomId).emit("participant-left", { socketId: oldSocketId, clientId });
          }
        }

        const isHostOrCoHost = clientId === room.hostClientId || room.coHosts.has(clientId);

        if (room.locked && !isHostOrCoHost) {
          socket.emit("join-error", {
            code: "ROOM_LOCKED",
            message: "This meeting is locked by the host.",
          });
          return;
        }

        if (room.passcode && !isHostOrCoHost && String(passcode).trim() !== room.passcode) {
          socket.emit("join-error", {
            code: "INVALID_PASSCODE",
            message: "Incorrect meeting passcode.",
          });
          return;
        }

        if (room.participants.size >= room.maxParticipants) {
          socket.emit("join-error", {
            code: "ROOM_FULL",
            message: `Meeting is full (max ${room.maxParticipants} participants).`,
          });
          return;
        }
      }

      const participant = {
        socketId: socket.id,
        clientId,
        userId,
        name: String(name || "Guest").trim().slice(0, 50),
        micOn: Boolean(micOn),
        camOn: Boolean(camOn),
        handRaised: false,
        screenSharing: false,
        isHost: clientId === room.hostClientId,
        isCoHost: room.coHosts.has(clientId),
        joinedAt: Date.now(),
      };

      room.participants.set(socket.id, participant);
      currentRoomId = roomId;
      socket.join(roomId);

      // Send full room state to the joining user
      socket.emit("room-joined", {
        ...serializeRoom(room),
        self: participant,
      });

      // Notify existing peers
      socket.to(roomId).emit("participant-joined", participant);
    });

    // --- WebRTC Signaling ---
    socket.on("webrtc-offer", ({ targetSocketId, offer }) => {
      if (!targetSocketId || !offer) return;
      io.to(targetSocketId).emit("webrtc-offer", {
        fromSocketId: socket.id,
        offer,
      });
    });

    socket.on("webrtc-answer", ({ targetSocketId, answer }) => {
      if (!targetSocketId || !answer) return;
      io.to(targetSocketId).emit("webrtc-answer", {
        fromSocketId: socket.id,
        answer,
      });
    });

    socket.on("webrtc-ice-candidate", ({ targetSocketId, candidate }) => {
      if (!targetSocketId || !candidate) return;
      io.to(targetSocketId).emit("webrtc-ice-candidate", {
        fromSocketId: socket.id,
        candidate,
      });
    });

    // --- Media & Hand State ---
    socket.on("media-state-change", ({ micOn, camOn, screenSharing }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.participants.get(socket.id);
      if (!p) return;

      if (typeof micOn === "boolean") p.micOn = micOn;
      if (typeof camOn === "boolean") p.camOn = camOn;
      if (typeof screenSharing === "boolean") p.screenSharing = screenSharing;

      io.to(currentRoomId).emit("participant-updated", p);
    });

    socket.on("toggle-hand", ({ handRaised }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.participants.get(socket.id);
      if (!p) return;

      p.handRaised = Boolean(handRaised);
      io.to(currentRoomId).emit("participant-updated", p);
    });

    // --- In-Call Chat ---
    socket.on("chat-message", ({ text = "", file = null }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const p = room?.participants.get(socket.id);
      if (!room || !p) return;

      if (!room.permissions.allowChat && !isModerator(room, p)) {
        socket.emit("action-error", { message: "Chat is currently disabled by the host." });
        return;
      }

      const trimmedText = String(text || "").trim();
      if (!trimmedText && !file) return;

      io.to(currentRoomId).emit("chat-message", {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        senderSocketId: socket.id,
        senderName: p.name,
        text: trimmedText,
        file: file || null,
        timestamp: Date.now(),
      });
    });

    // --- Host / Co-Host Moderation ---
    socket.on("moderate-mute", ({ targetSocketId }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const actor = room?.participants.get(socket.id);
      const target = room?.participants.get(targetSocketId);
      if (!room || !isModerator(room, actor) || !target) return;

      target.micOn = false;
      io.to(targetSocketId).emit("force-mute", { by: actor.name });
      io.to(currentRoomId).emit("participant-updated", target);
    });

    socket.on("moderate-kick", ({ targetSocketId }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const actor = room?.participants.get(socket.id);
      const target = room?.participants.get(targetSocketId);
      if (!room || !isModerator(room, actor) || !target) return;
      if (target.clientId === room.hostClientId) return; // Cannot kick host

      io.to(targetSocketId).emit("kicked", { by: actor.name });
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      targetSocket?.leave(currentRoomId);
      room.participants.delete(targetSocketId);
      io.to(currentRoomId).emit("participant-left", {
        socketId: targetSocketId,
        clientId: target.clientId,
      });
    });

    socket.on("moderate-lock", ({ locked }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const actor = room?.participants.get(socket.id);
      if (!room || !isModerator(room, actor)) return;

      room.locked = Boolean(locked);
      io.to(currentRoomId).emit("room-settings-updated", {
        locked: room.locked,
        permissions: room.permissions,
      });
    });

    socket.on("moderate-cohost", ({ targetSocketId, makeCoHost }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const actor = room?.participants.get(socket.id);
      const target = room?.participants.get(targetSocketId);
      if (!room || actor?.clientId !== room.hostClientId || !target) return;

      if (makeCoHost) {
        room.coHosts.add(target.clientId);
      } else {
        room.coHosts.delete(target.clientId);
      }
      target.isCoHost = Boolean(makeCoHost);

      io.to(currentRoomId).emit("participant-updated", target);
    });

    socket.on("moderate-permissions", ({ allowScreenShare, allowChat }) => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const actor = room?.participants.get(socket.id);
      if (!room || !isModerator(room, actor)) return;

      if (typeof allowScreenShare === "boolean") {
        room.permissions.allowScreenShare = allowScreenShare;
      }
      if (typeof allowChat === "boolean") {
        room.permissions.allowChat = allowChat;
      }

      io.to(currentRoomId).emit("room-settings-updated", {
        locked: room.locked,
        permissions: room.permissions,
      });
    });

    socket.on("end-meeting", () => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      const actor = room?.participants.get(socket.id);
      if (!room || actor?.clientId !== room.hostClientId) return;

      io.to(currentRoomId).emit("meeting-ended", { by: actor.name });
      rooms.delete(currentRoomId);
    });

    const handleLeave = () => {
      if (!currentRoomId) return;
      const room = rooms.get(currentRoomId);
      if (!room) return;

      const p = room.participants.get(socket.id);
      room.participants.delete(socket.id);
      socket.leave(currentRoomId);

      if (p) {
        socket.to(currentRoomId).emit("participant-left", {
          socketId: socket.id,
          clientId: p.clientId,
        });
      }

      if (room.participants.size === 0) {
        rooms.delete(currentRoomId);
      }
      currentRoomId = null;
    };

    socket.on("leave-room", handleLeave);
    socket.on("disconnect", handleLeave);
  });

  return io;
}
