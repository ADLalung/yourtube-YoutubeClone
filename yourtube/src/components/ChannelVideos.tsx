import React, { useState } from "react";
import VideoCard from "@/components/videocard";
import { Trash2 } from "lucide-react";
import { Button } from "./ui/button";

interface ChannelVideosProps {
  videos: any[];
  isOwner?: boolean;
  onDeleteVideo?: (videoId: string) => Promise<void> | void;
}

const ChannelVideos = ({ videos, isOwner = false, onDeleteVideo }: ChannelVideosProps) => {
  const [deletingId, setDeletingId] = useState<string | null>(null);

  if (!videos || videos.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-gray-600">No video Uploaded yet</p>
      </div>
    );
  }

  const handleDeleteClick = async (e: React.MouseEvent, video: any) => {
    e.preventDefault();
    e.stopPropagation();
    if (!onDeleteVideo) return;

    const confirmed = window.confirm(`Delete "${video.videotitle}"? This action cannot be undone.`);
    if (!confirmed) return;

    try {
      setDeletingId(video._id);
      await onDeleteVideo(video._id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div>
      <h2 className="text-xl font-semibold mb-4">Videos</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {videos.map((video: any) => (
          <div key={video._id} className="relative group flex flex-col">
            <VideoCard video={video} />
            {isOwner && onDeleteVideo && (
              <div className="mt-2 flex justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={deletingId === video._id}
                  onClick={(e) => handleDeleteClick(e, video)}
                  className="h-7 px-2.5 text-xs gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingId === video._id ? "Deleting..." : "Delete"}
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default ChannelVideos;
