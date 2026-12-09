import React, { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Videoplayer from "@/components/Videoplayer";
import VideoInfo from "@/components/VideoInfo";
import Comments from "@/components/Comments";
import RelatedVideos from "@/components/RelatedVideos";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";
import { toast } from "sonner";

const index = () => {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useUser();

  const [currentVideo, setCurrentVideo] = useState<any>(null);
  const [allVideos, setAllVideos] = useState<any[]>([]);
  const [loading, setloading] = useState(true);
  const [isTheater, setIsTheater] = useState(false);

  // Retrieve or generate a persistent deviceId for registered device tracking
  const getDeviceId = () => {
    if (typeof window === "undefined") return "browser-client";
    let devId = localStorage.getItem("yt_device_id");
    if (!devId) {
      devId = "dev_" + Math.random().toString(36).substring(2, 12) + "_" + Date.now();
      localStorage.setItem("yt_device_id", devId);
    }
    return devId;
  };

  const handleDownload = async () => {
    if (!user) {
      toast.error("Please login first to download videos!");
      return;
    }

    if (!currentVideo?._id) {
      toast.error("Video is not ready yet. Please try again.");
      return;
    }

    try {
      const deviceId = getDeviceId();
      const { data } = await axiosInstance.post(`/download/${currentVideo._id}`, {
        userId: user._id,
        deviceId,
      });

      if (data?.quota) {
        if (data.alreadyDownloaded) {
          toast.info(
            `Already downloaded today. Quota not deducted (${data.quota.remaining}/${data.quota.dailyLimit} remaining).`
          );
        } else {
          toast.success(
            `Download started! ${data.quota.remaining}/${data.quota.dailyLimit} downloads remaining today (${data.quota.subscriptionTier} plan).`
          );
        }
      }

      if (data?.url) {
        // Trigger browser download
        const downloadWindow = window.open(data.url, "_blank");
        if (!downloadWindow) {
          // Fallback if popup blocked: create temporary anchor
          const link = document.createElement("a");
          link.href = data.url;
          link.download = currentVideo.videotitle || "video.mp4";
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        }
      }
    } catch (error: any) {
      console.error("Download failed:", error);
      const backendMessage =
        error?.response?.data?.error ||
        error?.response?.data?.message ||
        error?.message ||
        "Download failed";
      toast.error(backendMessage);
    }
  };

  useEffect(() => {
    if (!id || typeof id !== "string") return;

    const fetchvideo = async () => {
      try {
        const res = await axiosInstance.get("/video/getall");
        const videoMatch = res.data?.find((vid: any) => vid._id === id);
        setCurrentVideo(videoMatch);
        setAllVideos(res.data || []);
      } catch (error) {
        console.log(error);
      } finally {
        setloading(false);
      }
    };
    fetchvideo();
  }, [id]);

  if (loading) return <div>Loading...</div>;

  if (!currentVideo) {
    return <div>Video not found</div>;
  }

  const currentIndex = allVideos.findIndex((v: any) => v._id === currentVideo._id);
  const nextVideo =
    allVideos.length > 1
      ? allVideos[(currentIndex + 1) % allVideos.length]
      : null;

  const handleNextVideo = (nextId: string) => {
    router.push(`/watch/${nextId}`);
  };

  return (
    <div className="flex-1 min-h-screen bg-background text-foreground">
      <div className="max-w-7xl mx-auto p-4 space-y-4">
        {isTheater && (
          <div className="w-full">
            <Videoplayer
              video={currentVideo}
              nextVideo={nextVideo}
              onNextVideo={handleNextVideo}
              isTheater={isTheater}
              onToggleTheater={() => setIsTheater((prev) => !prev)}
            />
          </div>
        )}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {!isTheater && (
              <Videoplayer
                video={currentVideo}
                nextVideo={nextVideo}
                onNextVideo={handleNextVideo}
                isTheater={isTheater}
                onToggleTheater={() => setIsTheater((prev) => !prev)}
              />
            )}
            <VideoInfo video={currentVideo} download={handleDownload} />
            <Comments videoId={id} />
          </div>
          <div className="space-y-4">
            <RelatedVideos videos={allVideos} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default index;
