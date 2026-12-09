"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { MoreVertical, X, Clock, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";

function safeTimeAgo(value: unknown): string {
  if (!value) return "recently";
  const d = new Date(value as string | number | Date);
  if (Number.isNaN(d.getTime())) return "recently";
  return `${formatDistanceToNow(d)} ago`;
}

export default function WatchLaterContent() {
  const [watchLater, setWatchLater] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { user } = useUser();

  useEffect(() => {
    if (user?._id) {
      loadWatchLater();
    } else {
      setWatchLater([]);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?._id]);

  const loadWatchLater = async () => {
    if (!user?._id) return;
    setLoading(true);
    try {
      const watchLaterData = await axiosInstance.get(`/watch/${user._id}`);
      const list = Array.isArray(watchLaterData.data) ? watchLaterData.data : [];
      setWatchLater(list.filter((item) => Boolean(item?.videoid?._id)));
    } catch (error) {
      console.error("Error loading watch later:", error);
      setWatchLater([]);
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveFromWatchLater = async (videoId: string, watchLaterId: string) => {
    if (!user?._id) return;
    try {
      await axiosInstance.post(`/watch/${videoId}`, { userId: user._id });
      setWatchLater((prev) => prev.filter((item) => item._id !== watchLaterId));
    } catch (error) {
      console.error("Error removing from watch later:", error);
    }
  };

  if (!user) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">Save videos for later</h2>
        <p className="text-gray-600">
          Sign in to access your Watch later playlist.
        </p>
      </div>
    );
  }

  if (loading) {
    return <div>Loading watch later...</div>;
  }

  const validVideos = watchLater.filter((item) => Boolean(item?.videoid?._id));

  if (validVideos.length === 0) {
    return (
      <div className="text-center py-12">
        <Clock className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">No videos saved</h2>
        <p className="text-gray-600">
          Videos you save for later will appear here.
        </p>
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
                Added {safeTimeAgo(item.createdAt)}
              </p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger className="opacity-0 group-hover:opacity-100 p-2 rounded-md hover:bg-gray-100 self-start">
                <MoreVertical className="w-4 h-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => handleRemoveFromWatchLater(item.videoid._id, item._id)}
                >
                  <X className="w-4 h-4 mr-2" />
                  Remove from Watch later
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>
    </div>
  );
}
