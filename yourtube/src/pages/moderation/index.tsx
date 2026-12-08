"use client";
import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  ShieldAlert,
  Flag,
  CheckCircle2,
  Trash2,
  RefreshCw,
  FileWarning,
  MessageSquare,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { toast } from "sonner";

export default function ModerationDashboardPage() {
  const router = useRouter();
  const { videoId } = router.query;
  const { user, setIsSignInModalOpen } = useUser();

  const [flaggedComments, setFlaggedComments] = useState<any[]>([]);
  const [moderationLogs, setModerationLogs] = useState<any[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const { data } = await axiosInstance.get("/comment/moderation/dashboard", {
        params: videoId ? { videoId } : undefined,
      });
      setFlaggedComments(data?.flaggedComments || []);
      setModerationLogs(data?.moderationLogs || []);
      setIsAdmin(Boolean(data?.isAdmin));
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Failed to load moderation records"
      );
    } finally {
      setLoading(false);
    }
  }, [user, videoId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleReview = async (
    commentId: string,
    decision: "approve" | "remove"
  ) => {
    try {
      await axiosInstance.post(`/comment/moderation/${commentId}/review`, {
        decision,
      });
      toast.success(
        decision === "approve"
          ? "Comment approved and unflagged."
          : "Comment removed after review."
      );
      loadDashboard();
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || "Only admins or the video owner can moderate this comment."
      );
    }
  };

  if (!user) {
    return (
      <main className="flex-1 p-6 max-w-4xl mx-auto">
        <div className="rounded-xl border border-border bg-card p-10 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 mx-auto text-amber-600" />
          <h1 className="text-2xl font-bold">Comment Moderation &amp; Reports</h1>
          <p className="text-sm text-muted-foreground">
            Sign in to view flagged comments, report logs, and automated moderation records.
          </p>
          <Button onClick={() => setIsSignInModalOpen(true)}>Sign in</Button>
        </div>
      </main>
    );
  }

  return (
    <main className="flex-1 p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShieldAlert className="w-7 h-7 text-amber-600 dark:text-amber-400" />
            Comment Moderation &amp; Audit Logs
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review user-reported comments, report logs, and automated profanity/spam/rate-limit records.{" "}
            {isAdmin ? "(Administrator access)" : "(Creator / User scope)"}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={loadDashboard}
          disabled={loading}
          className="gap-2 self-start"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Flagged Comments Queue */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Flag className="w-5 h-5 text-red-600" />
          Flagged Comments Queue ({flaggedComments.length})
        </h2>

        {flaggedComments.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            No flagged comments awaiting review.
          </p>
        ) : (
          <div className="space-y-3">
            {flaggedComments.map((fc) => (
              <div
                key={fc._id}
                className="rounded-lg border border-border p-4 space-y-3 bg-muted/20"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-sm">{fc.usercommented}</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 font-semibold">
                      {fc.reportCount || 0} report(s)
                    </span>
                    <span className="px-2 py-0.5 rounded bg-muted text-muted-foreground capitalize">
                      Status: {fc.moderationStatus}
                    </span>
                    <span className="text-muted-foreground">
                      Dislikes: {fc.dislikeCount || 0} (never auto-deleted)
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleReview(fc._id, "approve")}
                      className="gap-1.5 text-emerald-700 dark:text-emerald-400"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleReview(fc._id, "remove")}
                      className="gap-1.5 text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </Button>
                  </div>
                </div>

                <p className="text-sm p-2.5 rounded bg-background border border-border">
                  {fc.commentbody}
                </p>

                {Array.isArray(fc.reports) && fc.reports.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-muted-foreground">
                      Report Logs:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {fc.reports.map((rep: any) => (
                        <div
                          key={rep._id}
                          className="text-xs rounded border border-border p-2 bg-background/60"
                        >
                          <div className="flex items-center justify-between font-medium">
                            <span className="capitalize">Reason: {rep.reason}</span>
                            <span className="text-muted-foreground">
                              by {rep.reporterName}
                            </span>
                          </div>
                          {rep.details && (
                            <p className="text-muted-foreground mt-1">{rep.details}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Complete Moderation & Filter Log */}
      <section className="rounded-xl border border-border bg-card p-5 space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <FileWarning className="w-5 h-5 text-amber-600" />
          Moderation &amp; Comment Audit History ({moderationLogs.length})
        </h2>

        {moderationLogs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-4">
            No moderation events logged yet.
          </p>
        ) : (
          <div className="space-y-2">
            {moderationLogs.map((log) => (
              <div
                key={log._id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs bg-muted/10"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold px-2 py-0.5 rounded bg-muted text-foreground">
                      {log.action}
                    </span>
                    <span className="font-medium">{log.username}</span>
                    {log.ipAddress && (
                      <span className="font-mono text-muted-foreground">
                        IP: {log.ipAddress}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground">{log.reason}</p>
                  {log.contentSnippet && (
                    <p className="text-foreground/80 italic flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 shrink-0" />
                      &ldquo;{log.contentSnippet}&rdquo;
                    </p>
                  )}
                </div>
                <span className="text-muted-foreground shrink-0">
                  {new Date(log.createdAt).toLocaleString("en-IN")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
