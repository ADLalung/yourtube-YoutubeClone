"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { MoreVertical, X, ThumbsUp, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

function safeTimeAgo(value: unknown): string {
  if (!value) return "recently";
  const d = new Date(value as string | number | Date);
  if (Number.isNaN(d.getTime())) return "recently";
  return `${formatDistanceToNow(d)} ago`;
}

export default function LikedVideosContent() {
  const [likedVideos, setLikedVideos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useUser();

  useEffect(() => {
    if (user?._id) {
      loadLikedVideos();
    } else {
      setLikedVideos([]);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id]);

  const loadLikedVideos = async () => {
    if (!user?._id) return;
    setLoading(true);
    try {
      const likedData = await axiosInstance.get(`/like/${user._id}`);
      const list = Array.isArray(likedData.data) ? likedData.data : [];
      setLikedVideos(list.filter((item) => Boolean(item?.videoid?._id)));
    } catch (error) {
      console.error("Error loading liked videos:", error);
      setLikedVideos([]);
    } finally {
      setLoading(false);
    }
  };

  const handleUnlikeVideo = async (videoId: string, likedVideoId: string) => {
    if (!user?._id) return;
    try {
      await axiosInstance.post(`/like/${videoId}`, { userId: user._id });
      setLikedVideos((prev) => prev.filter((item) => item._id !== likedVideoId));
    } catch (error) {
      console.error("Error unliking video:", error);
    }
  };

  if (!user) {
    return (
      <div className="text-center py-12">
        <ThumbsUp className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          Keep track of videos you like
        </h2>
        <p className="text-gray-600">Sign in to see your liked videos.</p>
      </div>
    );
  }

  if (loading) {
    return <div>Loading liked videos...</div>;
  }

  const validVideos = likedVideos.filter((item) => Boolean(item?.videoid?._id));

  if (validVideos.length === 0) {
    return (
      <div className="text-center py-12">
        <ThumbsUp className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">No liked videos yet</h2>
        <p className="text-gray-600">Videos you like will appear here.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">{validVideos.length} videos</p>
        <Link href={`/watch/${validVideos[0].videoid._id}`}>
          <Button className="flex items-center gap-2">
            <Play className="w-4 h-4" />
            Play all
          </Button>
        </Link>
      </div>

      <div className="space-y-4">
        {validVideos.map((item) => (
          <div key={item._id} className="flex gap-4 group">
            <Link href={`/watch/${item.videoid._id}`} className="flex-shrink-0">
              <div className="relative w-40 aspect-video bg-gray-100 rounded overflow-hidden">
                <video
                  src={`${process.env.NEXT_PUBLIC_BACKEND_URL}/${item.videoid?.filepath || ""}`}
                  className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-200"
                />
              </div>
            </Link>

            <div className="flex-1 min-w-0">
              <Link href={`/watch/${item.videoid._id}`}>
                <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-600 mb-1">
                  {item.videoid.videotitle || "Untitled video"}
                </h3>
              </Link>
              <p className="text-sm text-gray-600">
                {item.videoid.videochanel || "Channel"}
              </p>
              <p className="text-sm text-gray-600">
                {(item.videoid.views ?? 0).toLocaleString()} views •{" "}
                {safeTimeAgo(item.videoid.createdAt)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Liked {safeTimeAgo(item.createdAt)}
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger className="opacity-0 group-hover:opacity-100 p-2 rounded-md hover:bg-gray-100 self-start">
                <MoreVertical className="w-4 h-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => handleUnlikeVideo(item.videoid._id, item._id)}
                >
                  <X className="w-4 h-4 mr-2" />
                  Remove from liked videos
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>
    </div>
  );
}
