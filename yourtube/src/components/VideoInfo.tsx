import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import {
  Clock,
  Download,
  MoreHorizontal,
  Share,
  ThumbsDown,
  ThumbsUp,
  Crown,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";

const VideoInfo = ({ video, download }: any) => {
  const [likes, setlikes] = useState(video.Like || 0);
  const [dislikes, setDislikes] = useState(video.Dislike || 0);
  const [isLiked, setIsLiked] = useState(false);
  const [isDisliked, setIsDisliked] = useState(false);
  const [showFullDescription, setShowFullDescription] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const { user } = useUser();
  const [isWatchLater, setIsWatchLater] = useState(false);

  const handleDownloadClick = async () => {
    if (!user) {
      alert("Please login first to download videos!");
      return;
    }

    if (!video?._id || typeof download !== "function") {
      alert("Video is not ready yet. Please try again.");
      return;
    }

    try {
      setIsDownloading(true);
      await download();
    } catch (error) {
      console.error("Download failed:", error);
      alert("Download failed");
    } finally {
      setIsDownloading(false);
    }
  };

  useEffect(() => {
    setlikes(video.Like || 0);
    setDislikes(video.Dislike || 0);
    setIsLiked(false);
    setIsDisliked(false);
  }, [video]);

  useEffect(() => {
    const handleviews = async () => {
      if (user) {
        try {
          return await axiosInstance.post(`/history/${video._id}`, {
            userId: user?._id,
          });
        } catch (error) {
          return console.log(error);
        }
      } else {
        return await axiosInstance.post(`/history/views/${video?._id}`);
      }
    };
    handleviews();
  }, [user]);

  const handleLike = async () => {
    if (!user) return;
    try {
      const res = await axiosInstance.post(`/like/${video._id}`, {
        userId: user?._id,
      });
      if (res.data.liked) {
        if (isLiked) {
          setlikes((prev: any) => prev - 1);
          setIsLiked(false);
        } else {
          setlikes((prev: any) => prev + 1);
          setIsLiked(true);
          if (isDisliked) {
            setDislikes((prev: any) => prev - 1);
            setIsDisliked(false);
          }
        }
      }
    } catch (error) {
      console.log(error);
    }
  };

  const handleWatchLater = async () => {
    try {
      const res = await axiosInstance.post(`/watch/${video._id}`, {
        userId: user?._id,
      });
      if (res.data.watchlater) {
        setIsWatchLater(!isWatchLater);
      } else {
        setIsWatchLater(false);
      }
    } catch (error) {
      console.log(error);
    }
  };

  const handleDislike = async () => {
    if (!user) return;
    try {
      const res = await axiosInstance.post(`/like/${video._id}`, {
        userId: user?._id,
      });
      if (!res.data.liked) {
        if (isDisliked) {
          setDislikes((prev: any) => prev - 1);
          setIsDisliked(false);
        } else {
          setDislikes((prev: any) => prev + 1);
          setIsDisliked(true);
          if (isLiked) {
            setlikes((prev: any) => prev - 1);
            setIsLiked(false);
          }
        }
      }
    } catch (error) {
      console.log(error);
    }
  };

  const formattedDate = video?.createdAt
    ? formatDistanceToNow(new Date(video.createdAt), { addSuffix: true })
    : "recently";

  return (
    <div className="space-y-4">
      {/* Title & Badges */}
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {video?.isPremium && (
            <span className="inline-flex items-center gap-1 bg-amber-500 text-black text-xs font-extrabold px-2 py-0.5 rounded">
              <Crown className="w-3.5 h-3.5" />
              {video.minTier || "Bronze"}+ Exclusive
            </span>
          )}
          {video?.isCourse && (
            <span className="inline-flex items-center gap-1 bg-blue-600 text-white text-xs font-bold px-2 py-0.5 rounded">
              <BookOpen className="w-3.5 h-3.5" />
              {video.courseTitle || "Premium Course"}
            </span>
          )}
        </div>
        <h1 className="text-xl font-semibold text-gray-900">{video.videotitle}</h1>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <Avatar className="w-10 h-10">
            <AvatarFallback>{video.videochanel?.[0] || "Y"}</AvatarFallback>
          </Avatar>
          <div>
            <h3 className="font-medium text-gray-900">{video.videochanel}</h3>
            <p className="text-sm text-gray-600">Creator Channel</p>
          </div>
          <Button className="ml-4 bg-black text-white hover:bg-gray-800">Subscribe</Button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-gray-100 rounded-full">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-l-full"
              onClick={handleLike}
            >
              <ThumbsUp
                className={`w-4 h-4 mr-1.5 ${
                  isLiked ? "fill-black text-black" : ""
                }`}
              />
              {(likes || 0).toLocaleString()}
            </Button>
            <div className="w-px h-6 bg-gray-300" />
            <Button
              variant="ghost"
              size="sm"
              className="rounded-r-full"
              onClick={handleDislike}
            >
              <ThumbsDown
                className={`w-4 h-4 mr-1.5 ${
                  isDisliked ? "fill-black text-black" : ""
                }`}
              />
              {(dislikes || 0).toLocaleString()}
            </Button>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className={`bg-gray-100 rounded-full ${
              isWatchLater ? "text-primary" : ""
            }`}
            onClick={handleWatchLater}
          >
            <Clock className="w-4 h-4 mr-1.5" />
            {isWatchLater ? "Saved" : "Watch Later"}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="bg-gray-100 rounded-full"
          >
            <Share className="w-4 h-4 mr-1.5" />
            Share
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="bg-gray-100 rounded-full font-medium"
            disabled={isDownloading}
            onClick={handleDownloadClick}
          >
            <Download className="w-4 h-4 mr-1.5" />
            {isDownloading ? "Preparing..." : "Download"}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="bg-gray-100 rounded-full"
          >
            <MoreHorizontal className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="bg-gray-100 rounded-lg p-4">
        <div className="flex gap-4 text-sm font-medium mb-2 text-gray-700">
          <span>{(video.views || 0).toLocaleString()} views</span>
          <span>{formattedDate}</span>
          {video?.isPremium && (
            <span className="text-amber-800 font-bold flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Premium Content
            </span>
          )}
        </div>
        <div className={`text-sm text-gray-800 ${showFullDescription ? "" : "line-clamp-3"}`}>
          <p>
            {video.courseTitle
              ? `Official Course: ${video.courseTitle}. Stream high-definition learning materials anytime.`
              : "Welcome to this stream. Subscribe to the channel and upgrade to YourTube Premium for unlimited 4K downloads and an ad-free experience."}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="mt-2 p-0 h-auto font-medium text-xs text-gray-600"
          onClick={() => setShowFullDescription(!showFullDescription)}
        >
          {showFullDescription ? "Show less" : "Show more"}
        </Button>
      </div>
    </div>
  );
};

export default VideoInfo;
