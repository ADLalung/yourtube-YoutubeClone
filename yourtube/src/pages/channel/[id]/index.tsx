import ChannelHeader from "@/components/ChannelHeader";
import Channeltabs from "@/components/Channeltabs";
import ChannelVideos from "@/components/ChannelVideos";
import VideoUploader from "@/components/VideoUploader";
import DownloadedContent from "@/components/DownloadedContent";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";

const index = () => {
  const router = useRouter();
  const { id } = router.query;
  const { user } = useUser();

  const [videos, setvideo] = useState<any[]>([]);
  const [loading, setloading] = useState(true);
  const [activeTab, setActiveTab] = useState<string>("videos");

  const fetchvideo = async () => {
    if (!id || typeof id !== "string") return;
    try {
      setloading(true);
      const res = await axiosInstance.get("/video/getall");
      const allVideos = res.data || [];
      const channelVideos = allVideos.filter(
        (v: any) => v.uploader && String(v.uploader) === String(id)
      );
      setvideo(channelVideos);
    } catch (error) {
      console.log(error);
    } finally {
      setloading(false);
    }
  };

  useEffect(() => {
    fetchvideo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const isOwner = Boolean(user && user._id && id && String(user._id) === String(id));
  const channel = user;

  const handleDeleteVideo = async (videoId: string) => {
    try {
      await axiosInstance.delete(`/video/delete/${videoId}`, {
        data: { userId: user?._id },
      });
      setvideo((prev) => prev.filter((v) => v._id !== videoId));
      toast.success("Video deleted successfully");
    } catch (error: any) {
      const msg = error?.response?.data?.message || "Failed to delete video";
      toast.error(msg);
    }
  };

  return (
    <div className="flex-1 min-h-screen bg-background text-foreground">
      <div className="max-w-full mx-auto">
        <ChannelHeader channel={channel} user={user} />
        <Channeltabs
          activeTab={activeTab}
          onTabChange={setActiveTab}
          isOwner={isOwner}
        />
        
        {activeTab === "videos" && (
          <>
            {isOwner && (
              <div className="px-4 py-4">
                <VideoUploader
                  channelId={id as string}
                  channelName={channel?.channelname || channel?.name || "Channel"}
                  onUploadSuccess={fetchvideo}
                />
              </div>
            )}
            <div className="px-4 pb-8">
              <ChannelVideos
                videos={videos}
                isOwner={isOwner}
                onDeleteVideo={handleDeleteVideo}
              />
            </div>
          </>
        )}

        {activeTab === "downloads" && isOwner && (
          <div className="px-6 py-6 max-w-4xl">
            <h2 className="text-xl font-bold mb-4">Your Downloads</h2>
            <DownloadedContent />
          </div>
        )}

        {activeTab === "about" && (
          <div className="px-6 py-6 max-w-2xl space-y-4">
            <h2 className="text-xl font-bold">About {channel?.name || "Channel"}</h2>
            <p className="text-gray-700 whitespace-pre-wrap">{channel?.description || "No description provided."}</p>
            <div className="border-t pt-4 text-sm text-gray-500">
              <p>Joined {channel?.joinedon ? new Date(channel.joinedon).toLocaleDateString() : "Recently"}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default index;
