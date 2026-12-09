"use client";
import { Check, FileVideo, Upload, X, Crown, BookOpen, Image as ImageIcon } from "lucide-react";
import React, { ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Progress } from "./ui/progress";
import axiosInstance from "@/lib/axiosinstance";

const VideoUploader = ({ channelId, channelName, onUploadSuccess }: any) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [isPremium, setIsPremium] = useState(false);
  const [minTier, setMinTier] = useState<"Bronze" | "Silver" | "Gold">("Bronze");
  const [isCourse, setIsCourse] = useState(false);
  const [courseTitle, setCourseTitle] = useState("");
  const [thumbnail, setThumbnail] = useState("");
  const [uploadComplete, setUploadComplete] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const thumbInputRef = useRef<HTMLInputElement>(null);

  const captureFrameFromVideo = (file: File) => {
    const url = URL.createObjectURL(file);
    const vid = document.createElement("video");
    vid.preload = "metadata";
    vid.muted = true;
    vid.playsInline = true;
    vid.src = url;

    vid.onloadedmetadata = () => {
      const targetTime = Math.min(1, Math.max(0.1, (vid.duration || 1) * 0.15));
      vid.currentTime = targetTime;
    };

    vid.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 360;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
          setThumbnail(canvas.toDataURL("image/jpeg", 0.75));
        }
      } catch {
        // Ignore capture failure
      } finally {
        URL.revokeObjectURL(url);
      }
    };

    vid.onerror = () => {
      URL.revokeObjectURL(url);
    };
  };

  const handleThumbnailFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 360;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setThumbnail(canvas.toDataURL("image/jpeg", 0.8));
        }
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.src = url;
  };

  const handlefilechange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      const file = files[0];
      if (!file.type.startsWith("video/")) {
        toast.error("Please upload a valid video file.");
        return;
      }
      if (file.size > 100 * 1024 * 1024) {
        toast.error("File size exceeds 100MB limit.");
        return;
      }
      setVideoFile(file);
      captureFrameFromVideo(file);
      const filename = file.name;
      if (!videoTitle) {
        setVideoTitle(filename);
      }
    }
  };

  const resetForm = () => {
    setVideoFile(null);
    setVideoTitle("");
    setIsPremium(false);
    setMinTier("Bronze");
    setIsCourse(false);
    setCourseTitle("");
    setThumbnail("");
    setIsUploading(false);
    setUploadProgress(0);
    setUploadComplete(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    if (thumbInputRef.current) {
      thumbInputRef.current.value = "";
    }
  };

  const cancelUpload = () => {
    if (isUploading) {
      toast.error("Your video upload has been cancelled");
    }
    resetForm();
  };

  const handleUpload = async () => {
    if (!videoFile || !videoTitle.trim()) {
      toast.error("Please provide file and title");
      return;
    }
    const formdata = new FormData();
    formdata.append("file", videoFile);
    formdata.append("videotitle", videoTitle);
    formdata.append("videochanel", channelName);
    formdata.append("uploader", channelId);
    formdata.append("isPremium", String(isPremium));
    formdata.append("minTier", isPremium ? minTier : "Free");
    formdata.append("isCourse", String(isCourse));
    formdata.append("courseTitle", courseTitle);
    formdata.append("category", isCourse ? "Courses" : isPremium ? "Premium Exclusive" : "All");
    if (thumbnail) {
      formdata.append("thumbnail", thumbnail);
    }

    try {
      setIsUploading(true);
      setUploadProgress(0);
      await axiosInstance.post("/video/upload", formdata, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
        onUploadProgress: (progresEvent: any) => {
          const progress = Math.round(
            (progresEvent.loaded * 100) / progresEvent.total
          );
          setUploadProgress(progress);
        },
      });
      toast.success("Video uploaded successfully!");
      resetForm();
      onUploadSuccess?.();
    } catch (error) {
      console.error("Error uploading video:", error);
      toast.error("There was an error uploading your video. Please try again.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="bg-gray-50 rounded-lg p-6">
      <h2 className="text-xl font-semibold mb-4">Upload a video</h2>

      <div className="space-y-4">
        {!videoFile ? (
          <div
            className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer hover:bg-gray-100 transition-colors"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-12 h-12 mx-auto text-gray-400 mb-2" />
            <p className="text-lg font-medium">Drag and drop video files to upload</p>
            <p className="text-sm text-gray-500 mt-1">or click to select files</p>
            <p className="text-xs text-gray-400 mt-4">MP4, WebM, MOV or AVI • Up to 100MB</p>
            <input
              type="file"
              ref={fileInputRef}
              className="hidden"
              accept="video/*"
              onChange={handlefilechange}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-3 bg-white rounded-lg border">
              <div className="bg-blue-100 p-2 rounded-md">
                <FileVideo className="w-6 h-6 text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{videoFile.name}</p>
                <p className="text-sm text-gray-500">
                  {(videoFile.size / (1024 * 1024)).toFixed(2)} MB
                </p>
              </div>
              {!isUploading && (
                <Button variant="ghost" size="icon" onClick={cancelUpload}>
                  <X className="w-5 h-5" />
                </Button>
              )}
              {uploadComplete && (
                <div className="bg-green-100 p-1 rounded-full">
                  <Check className="w-5 h-5 text-green-600" />
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div>
                <Label htmlFor="title">Title (required)</Label>
                <Input
                  id="title"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="Add a title that describes your video"
                  disabled={isUploading || uploadComplete}
                  className="mt-1 bg-white"
                />
              </div>

              {/* Thumbnail Preview & Custom Picker */}
              <div className="space-y-2">
                <Label>Thumbnail</Label>
                <div className="flex items-center gap-4">
                  <div className="w-40 aspect-video rounded-md overflow-hidden bg-gray-200 border border-gray-300 flex items-center justify-center shrink-0">
                    {thumbnail ? (
                      <img src={thumbnail} alt="Thumbnail preview" className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-6 h-6 text-gray-400" />
                    )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <input
                      ref={thumbInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleThumbnailFile}
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isUploading || uploadComplete}
                      onClick={() => thumbInputRef.current?.click()}
                      className="text-xs"
                    >
                      {thumbnail ? "Change Thumbnail" : "Upload Thumbnail"}
                    </Button>
                    {videoFile && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        disabled={isUploading || uploadComplete}
                        onClick={() => captureFrameFromVideo(videoFile)}
                        className="text-xs justify-start px-2"
                      >
                        Auto-capture from video
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Premium Video Configuration */}
              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg space-y-3 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isPremiumCheck"
                    checked={isPremium}
                    onChange={(e) => setIsPremium(e.target.checked)}
                    className="rounded text-amber-600 focus:ring-amber-500 w-4 h-4"
                  />
                  <Label htmlFor="isPremiumCheck" className="font-bold text-amber-900 flex items-center gap-1 cursor-pointer">
                    <Crown className="w-3.5 h-3.5 text-amber-600" />
                    Lock as Premium Subscriber-Only Video
                  </Label>
                </div>

                {isPremium && (
                  <div className="space-y-2 pl-6">
                    <Label className="text-gray-700">Minimum Required Subscription Tier</Label>
                    <div className="flex gap-2">
                      {(["Bronze", "Silver", "Gold"] as const).map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => setMinTier(tier)}
                          className={`px-3 py-1 rounded text-xs font-semibold border transition ${
                            minTier === tier
                              ? "bg-amber-600 text-white border-amber-600"
                              : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                          }`}
                        >
                          {tier}+
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Course Configuration */}
              <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="isCourseCheck"
                    checked={isCourse}
                    onChange={(e) => setIsCourse(e.target.checked)}
                    className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                  />
                  <Label htmlFor="isCourseCheck" className="font-bold text-blue-900 flex items-center gap-1 cursor-pointer">
                    <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                    Tag as Exclusive Course / Masterclass
                  </Label>
                </div>

                {isCourse && (
                  <div className="pl-6">
                    <Input
                      placeholder="Course name or curriculum title (e.g. Next.js 16 Masterclass)"
                      value={courseTitle}
                      onChange={(e) => setCourseTitle(e.target.value)}
                      className="bg-white text-xs mt-1"
                    />
                  </div>
                )}
              </div>
            </div>

            {isUploading && (
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>Uploading...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} className="h-2" />
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              {!uploadComplete && (
                <>
                  <Button variant="outline" onClick={cancelUpload} disabled={uploadComplete}>
                    Cancel
                  </Button>
                  <Button
                    onClick={handleUpload}
                    disabled={isUploading || !videoTitle.trim() || uploadComplete}
                    className="bg-red-600 hover:bg-red-700 text-white"
                  >
                    {isUploading ? "Uploading..." : "Upload Video"}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VideoUploader;
