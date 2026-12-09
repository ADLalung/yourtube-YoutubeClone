"use client";
import React from "react";

interface VideoThumbnailProps {
  video: {
    videotitle?: string;
    filepath?: string;
    thumbnail?: string;
  } | null | undefined;
  className?: string;
}

export default function VideoThumbnail({
  video,
  className = "object-cover w-full h-full group-hover:scale-105 transition-transform duration-200",
}: VideoThumbnailProps) {
  if (video?.thumbnail) {
    return (
      <img
        src={video.thumbnail}
        alt={video.videotitle || "Video thumbnail"}
        className={className}
      />
    );
  }

  const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000";
  const src = video?.filepath ? `${backendUrl}/${video.filepath}#t=0.5` : "";

  return (
    <video
      src={src}
      preload="metadata"
      muted
      playsInline
      className={className}
    />
  );
}
