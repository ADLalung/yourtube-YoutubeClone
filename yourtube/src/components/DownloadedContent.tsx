"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { formatDistanceToNow, format } from "date-fns";
import {
  MoreVertical,
  X,
  Download,
  CheckCircle,
  XCircle,
  AlertCircle,
  Loader2,
  HardDrive,
  Crown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Progress } from "@/components/ui/progress";
import axiosInstance from "@/lib/axiosinstance";
import { useUser } from "@/lib/AuthContext";

const statusIcon: Record<string, any> = {
  completed: <CheckCircle className="w-4 h-4 text-green-500" />,
  failed: <XCircle className="w-4 h-4 text-red-500" />,
  interrupted: <AlertCircle className="w-4 h-4 text-yellow-500" />,
  in_progress: <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />,
};

const planBadgeColor: Record<string, string> = {
  Free: "bg-gray-100 text-gray-700",
  Bronze: "bg-amber-100 text-amber-800",
  Silver: "bg-slate-200 text-slate-700",
  Gold: "bg-yellow-100 text-yellow-800",
};

function formatFileSize(size: string | number) {
  const bytes = typeof size === "string" ? parseInt(size, 10) : size;
  if (!bytes || isNaN(bytes)) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default function DownloadedContent() {
  const [downloads, setDownloads] = useState<any[]>([]);
  const [quota, setQuota] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { user } = useUser();

  useEffect(() => {
    if (user?._id) {
      loadDownloads();
    } else {
      setDownloads([]);
      setQuota(null);
      setLoading(false);
    }
  }, [user?._id]);

  const loadDownloads = async () => {
    if (!user) return;
    try {
      const response = await axiosInstance.get(`/download/list/${user?._id}`);
      setDownloads(response.data.downloads || []);
      setQuota(response.data.quota || null);
    } catch (error) {
      console.error("Error loading downloads:", error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return <div>Loading Downloaded videos...</div>;
  }

  const handleRemoveFromDownload = async (downloadId: string) => {
    try {
      await axiosInstance.delete(`/download/${downloadId}`, {
        data: { userId: user?._id },
      });
      setDownloads((prev) => prev.filter((item) => item._id !== downloadId));
    } catch (error) {
      console.error("Error removing from Download:", error);
    }
  };

  if (!user) {
    return (
      <div className="text-center py-12">
        <Download className="w-16 h-16 mx-auto text-gray-400 mb-4" />
        <h2 className="text-xl font-semibold mb-2">
          Keep track of what you download
        </h2>
        <p className="text-gray-600">
          Downloads isn't viewable when signed out.
        </p>
      </div>
    );
  }

  if (downloads.length === 0 && !loading) {
    return (
      <div>
        {/* Quota bar even when empty */}
        {quota && (
          <div className="mb-6 p-4 bg-gray-50 rounded-lg border">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-600" />
                <span className="font-semibold text-sm">
                  {quota.subscriptionTier} Plan
                </span>
                <Link
                  href="/subscriptions"
                  className="text-xs text-red-600 font-bold hover:underline ml-2"
                >
                  Upgrade Limits →
                </Link>
              </div>
              <span className="text-sm text-gray-600 font-medium">
                {quota.remaining} / {quota.dailyLimit} downloads remaining today
              </span>
            </div>
            <Progress
              value={
                quota.dailyLimit > 0
                  ? ((quota.dailyLimit - quota.remaining) / quota.dailyLimit) *
                    100
                  : 0
              }
              className="h-2"
            />
          </div>
        )}
        <div className="text-center py-12">
          <Download className="w-16 h-16 mx-auto text-gray-400 mb-4" />
          <h2 className="text-xl font-semibold mb-2">No downloads yet</h2>
          <p className="text-gray-600">
            Videos you download will appear here.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Quota summary bar */}
      {quota && (
        <div className="p-4 bg-gray-50 rounded-lg border">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Crown className="w-4 h-4 text-amber-600" />
              <span className="font-semibold text-sm">
                {quota.subscriptionTier} Plan
              </span>
              <Link
                href="/subscriptions"
                className="text-xs text-red-600 font-bold hover:underline ml-2"
              >
                Upgrade Limits →
              </Link>
            </div>
            <span className="text-sm text-gray-600 font-medium">
              {quota.remaining} / {quota.dailyLimit} downloads remaining today
            </span>
          </div>
          <Progress
            value={
              quota.dailyLimit > 0
                ? ((quota.dailyLimit - quota.remaining) / quota.dailyLimit) * 100
                : 0
            }
            className="h-2"
          />
        </div>
      )}

      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-600">{downloads.length} videos</p>
      </div>

      <div className="space-y-4">
        {downloads
          .filter((item) => Boolean(item?.videoid?._id))
          .map((item) => (
          <div key={item._id} className="flex gap-4 group">
            <Link href={`/watch/${item.videoid?._id}`} className="flex-shrink-0">
              <div className="relative w-40 aspect-video bg-gray-100 rounded overflow-hidden">
                <video
                  src={`${process.env.NEXT_PUBLIC_BACKEND_URL}/${item.videoid?.filepath}`}
                  className="object-cover group-hover:scale-105 transition-transform duration-200 w-full h-full"
                />
              </div>
            </Link>

            <div className="flex-1 min-w-0">
              <Link href={`/watch/${item.videoid?._id}`}>
                <h3 className="font-medium text-sm line-clamp-2 group-hover:text-blue-600 mb-1">
                  {item.videoid?.videotitle}
                </h3>
              </Link>
              <p className="text-sm text-gray-600">
                {item.videoid?.videochanel}
              </p>
              <p className="text-sm text-gray-600">
                {item.videoid?.views?.toLocaleString()} views •{" "}
                {item.videoid?.createdAt &&
                  formatDistanceToNow(new Date(item.videoid.createdAt))}{" "}
                ago
              </p>

              {/* Download metadata */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                {/* Download date/time */}
                <p className="text-xs text-gray-500">
                  Downloaded{" "}
                  {item.downloadedAt &&
                    format(new Date(item.downloadedAt), "MMM d, yyyy · h:mm a")}
                </p>

                {/* Status */}
                <span className="inline-flex items-center gap-1 text-xs">
                  {statusIcon[item.status] || statusIcon["completed"]}
                  <span className="capitalize">{item.status}</span>
                </span>

                {/* File size */}
                {item.fileSize && item.fileSize !== "0" && (
                  <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                    <HardDrive className="w-3 h-3" />
                    {formatFileSize(item.fileSize)}
                  </span>
                )}

                {/* Plan badge */}
                {item.subscriptionPlan && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-full ${
                      planBadgeColor[item.subscriptionPlan] ||
                      planBadgeColor["Free"]
                    }`}
                  >
                    {item.subscriptionPlan}
                  </span>
                )}
              </div>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger>
                <Button
                  variant="ghost"
                  size="icon"
                  className="opacity-0 group-hover:opacity-100"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() => handleRemoveFromDownload(item._id)}
                >
                  <X className="w-4 h-4 mr-2" />
                  Remove from downloads
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ))}
      </div>
    </div>
  );
}
