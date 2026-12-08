"use client";
import React from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Crown, Sparkles, BookOpen } from "lucide-react";

export default function VideoCard({ video }: any) {
  const isPremium = Boolean(video?.isPremium);
  const minTier = video?.minTier || "Bronze";

  const formattedDate = video?.createdAt
    ? formatDistanceToNow(new Date(video.createdAt), { addSuffix: true })
    : "recently";

  return (
    <Link href={`/watch/${video?._id}`} className="group">
      <div className="space-y-3">
        <div className="relative aspect-video rounded-lg overflow-hidden bg-muted">
          <video
            src={`${process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000"}/${video?.filepath}`}
            className="object-cover group-hover:scale-105 transition-transform duration-200 w-full h-full"
          />

          {/* Premium / Exclusive Course Badges */}
          {isPremium && (
            <div className="absolute top-2 left-2 flex items-center gap-1 bg-amber-500 text-black text-[10px] font-extrabold px-2 py-0.5 rounded shadow">
              <Crown className="w-3 h-3" />
              <span>{minTier} Exclusive</span>
            </div>
          )}

          {video?.isCourse && (
            <div className="absolute top-2 right-2 flex items-center gap-1 bg-blue-600 text-white text-[10px] font-bold px-2 py-0.5 rounded shadow">
              <BookOpen className="w-3 h-3" />
              <span>Course</span>
            </div>
          )}

          <div className="absolute bottom-2 right-2 bg-black/80 text-white text-xs px-1 rounded">
            10:24
          </div>
        </div>

        <div className="flex gap-3">
          <Avatar className="w-9 h-9 flex-shrink-0">
            <AvatarFallback>{video?.videochanel?.[0] || "Y"}</AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-500">
              {video?.videotitle}
            </h3>
            <p className="text-sm text-muted-foreground mt-1">{video?.videochanel}</p>
            <p className="text-sm text-muted-foreground">
              {(video?.views || 0).toLocaleString()} views • {formattedDate}
            </p>
          </div>
        </div>
      </div>
    </Link>
  );
}
