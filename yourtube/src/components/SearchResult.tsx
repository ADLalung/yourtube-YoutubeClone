import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import React, { useState, useEffect } from "react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import axiosInstance from "@/lib/axiosinstance";
import VideoThumbnail from "./VideoThumbnail";
import { Search } from "lucide-react";

function safeTimeAgo(value: unknown): string {
  if (!value) return "recently";
  const d = new Date(value as string | number | Date);
  if (Number.isNaN(d.getTime())) return "recently";
  return `${formatDistanceToNow(d)} ago`;
}

const SearchResult = ({ query }: { query: string }) => {
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const normalizedQuery = (query || "").trim();

  useEffect(() => {
    if (!normalizedQuery) {
      setResults([]);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const fetchResults = async () => {
      setLoading(true);
      try {
        const res = await axiosInstance.get("/video/getall");
        const allVideos = Array.isArray(res.data) ? res.data : [];
        const q = normalizedQuery.toLowerCase();
        const matched = allVideos.filter((vid: any) => {
          const title = (vid?.videotitle || "").toLowerCase();
          const channel = (vid?.videochanel || "").toLowerCase();
          const course = (vid?.courseTitle || "").toLowerCase();
          const category = (vid?.category || "").toLowerCase();
          return title.includes(q) || channel.includes(q) || course.includes(q) || category.includes(q);
        });
        if (!cancelled) {
          setResults(matched);
        }
      } catch (error) {
        console.error("Error searching videos:", error);
        if (!cancelled) {
          setResults([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchResults();
    return () => {
      cancelled = true;
    };
  }, [normalizedQuery]);

  if (!normalizedQuery) {
    return (
      <div className="text-center py-12 text-muted-foreground">
        <Search className="w-12 h-12 mx-auto mb-3 opacity-50" />
        <p>Enter a search term to find videos</p>
      </div>
    );
  }

  if (loading) {
    return <div className="py-8 text-sm text-muted-foreground">Searching videos...</div>;
  }

  if (results.length === 0) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold mb-2">No results found</h2>
        <p className="text-muted-foreground">
          Try different keywords or check your spelling.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        {results.map((video: any) => (
          <div key={video._id} className="flex flex-col sm:flex-row gap-4 group">
            <Link href={`/watch/${video._id}`} className="flex-shrink-0">
              <div className="relative w-full sm:w-80 aspect-video bg-muted rounded-lg overflow-hidden">
                <VideoThumbnail video={video} />
              </div>
            </Link>

            <div className="flex-1 min-w-0 py-1">
              <Link href={`/watch/${video._id}`}>
                <h3 className="font-medium text-lg line-clamp-2 group-hover:text-blue-600 mb-1.5">
                  {video.videotitle || "Untitled video"}
                </h3>
              </Link>

              <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
                <span>{(video.views ?? 0).toLocaleString()} views</span>
                <span>•</span>
                <span>{safeTimeAgo(video.createdAt)}</span>
              </div>

              <Link
                href={video.uploader ? `/channel/${video.uploader}` : "#"}
                className="flex items-center gap-2 mb-2 hover:text-blue-600 w-fit"
              >
                <Avatar className="w-6 h-6">
                  <AvatarFallback className="text-xs">
                    {video.videochanel?.[0]?.toUpperCase() || "Y"}
                  </AvatarFallback>
                </Avatar>
                <span className="text-sm text-muted-foreground">
                  {video.videochanel || "Channel"}
                </span>
              </Link>
            </div>
          </div>
        ))}
      </div>

      <div className="text-center py-4">
        <p className="text-sm text-muted-foreground">
          Showing {results.length} {results.length === 1 ? "result" : "results"} for &ldquo;{normalizedQuery}&rdquo;
        </p>
      </div>
    </div>
  );
};

export default SearchResult;
