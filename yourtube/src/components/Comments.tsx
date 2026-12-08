"use client";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "./ui/avatar";
import { Textarea } from "./ui/textarea";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "./ui/dialog";
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Languages,
  Flag,
  Pencil,
  Trash2,
  MapPin,
  Clock,
  ShieldAlert,
  RefreshCw,
  ArrowUpDown,
  AlertTriangle,
  CheckCircle2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { useUser } from "@/lib/AuthContext";
import axiosInstance from "@/lib/axiosinstance";
import { toast } from "sonner";

const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "hi", name: "Hindi" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "zh-CN", name: "Chinese" },
  { code: "ar", name: "Arabic" },
  { code: "pt", name: "Portuguese" },
  { code: "ru", name: "Russian" },
  { code: "ta", name: "Tamil" },
  { code: "te", name: "Telugu" },
  { code: "bn", name: "Bengali" },
  { code: "mr", name: "Marathi" },
  { code: "it", name: "Italian" },
];

const REPORT_REASONS = [
  { id: "spam", label: "Spam or misleading" },
  { id: "harassment", label: "Harassment or bullying" },
  { id: "offensive", label: "Offensive or hate speech" },
  { id: "misinformation", label: "Misinformation" },
  { id: "malicious_link", label: "Malicious link or scam" },
  { id: "other", label: "Other" },
];

interface CommentItem {
  _id: string;
  videoid: string;
  userid: string;
  parentCommentId: string | null;
  replyToUsername?: string | null;
  commentbody: string;
  usercommented: string;
  userHandle?: string;
  userImage?: string;
  userLocation?: string;
  originalLanguage?: string;
  detectedLanguageName?: string;
  translations?: Record<string, string>;
  mentions?: string[];
  likeCount: number;
  dislikeCount: number;
  replyCount: number;
  userHasLiked?: boolean;
  userHasDisliked?: boolean;
  userHasReported?: boolean;
  isEdited?: boolean;
  editedAt?: string | null;
  editVersion?: number;
  isDeleted?: boolean;
  isFlagged?: boolean;
  reportCount?: number;
  moderationStatus?: string;
  commentedon: string;
  canEdit?: boolean;
  canDelete?: boolean;
  editRemainingSeconds?: number;
  replies?: CommentItem[];
}

interface Participant {
  _id: string;
  name: string;
  userHandle: string;
  image?: string;
}

function formatDateTime(dateStr?: string | null) {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return String(dateStr);
  }
}

function renderBodyWithMentions(text: string) {
  const parts = String(text || "").split(/(@[a-zA-Z0-9_.-]{2,32})/g);
  return parts.map((part, idx) =>
    /^@[a-zA-Z0-9_.-]{2,32}$/.test(part) ? (
      <span
        key={idx}
        className="text-blue-600 dark:text-blue-400 font-semibold"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export default function Comments({ videoId }: { videoId: any }) {
  const { user, setIsSignInModalOpen } = useUser();

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [sortBy, setSortBy] = useState<
    "newest" | "oldest" | "most_liked" | "most_relevant"
  >("newest");
  const [preferredLang, setPreferredLang] = useState<string>("en");
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [loading, setLoading] = useState(true);

  // New comment state
  const [newComment, setNewComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Mention autocomplete state
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionSuggestions, setMentionSuggestions] = useState<Participant[]>([]);
  const [mentionTarget, setMentionTarget] = useState<"new" | "reply">("new");

  // CAPTCHA state
  const [captchaData, setCaptchaData] = useState<{
    captchaToken: string;
    question: string;
    svgDataUrl: string;
  } | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [pendingSubmitMode, setPendingSubmitMode] = useState<"new" | "reply">(
    "new"
  );

  // Reply state
  const [replyingToId, setReplyingToId] = useState<string | null>(null);
  const [replyToUser, setReplyToUser] = useState<string>("");
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);

  // Edit state
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingVersion, setEditingVersion] = useState<number>(1);
  const [editText, setEditText] = useState("");

  // Translation UI state per comment
  const [translatedView, setTranslatedView] = useState<
    Record<
      string,
      {
        text?: string;
        targetLang?: string;
        sourceLanguage?: string;
        loading?: boolean;
        error?: string | null;
        showTranslated?: boolean;
      }
    >
  >({});

  // Report modal state
  const [reportingComment, setReportingComment] = useState<CommentItem | null>(
    null
  );
  const [reportReason, setReportReason] = useState("spam");
  const [reportDetails, setReportDetails] = useState("");
  const [isReporting, setIsReporting] = useState(false);

  const newTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (user?.preferredLanguage) {
      setPreferredLang(user.preferredLanguage);
    }
  }, [user?.preferredLanguage]);

  const loadComments = useCallback(async () => {
    if (!videoId || typeof videoId !== "string") return;
    try {
      setLoading(true);
      const res = await axiosInstance.get(`/comment/${videoId}`, {
        params: { sort: sortBy },
      });
      setComments(res.data?.comments || []);
      setTotalCount(res.data?.totalCount || 0);
      setParticipants(res.data?.participants || []);
    } catch (error) {
      console.error("Failed to load comments:", error);
    } finally {
      setLoading(false);
    }
  }, [videoId, sortBy]);

  useEffect(() => {
    loadComments();
  }, [loadComments]);

  // Mention search effect
  useEffect(() => {
    if (mentionQuery === null) {
      setMentionSuggestions([]);
      return;
    }
    const qLower = mentionQuery.toLowerCase();
    const localMatches = participants.filter(
      (p) =>
        p.userHandle.toLowerCase().includes(qLower) ||
        p.name.toLowerCase().includes(qLower)
    );
    setMentionSuggestions(localMatches.slice(0, 6));

    const timer = setTimeout(async () => {
      try {
        const { data } = await axiosInstance.get("/comment/users/search", {
          params: { q: mentionQuery },
        });
        const merged = new Map<string, Participant>();
        for (const p of localMatches) merged.set(p.userHandle, p);
        for (const u of data?.users || []) {
          if (!merged.has(u.userHandle)) merged.set(u.userHandle, u);
        }
        setMentionSuggestions(Array.from(merged.values()).slice(0, 6));
      } catch {
        // Keep local participant matches
      }
    }, 180);

    return () => clearTimeout(timer);
  }, [mentionQuery, participants]);

  const handleTextChangeWithMentions = (
    value: string,
    target: "new" | "reply"
  ) => {
    if (target === "new") {
      setNewComment(value);
      setComposerError(null);
    } else {
      setReplyText(value);
      setReplyError(null);
    }
    const match = value.match(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/);
    if (match) {
      setMentionTarget(target);
      setMentionQuery(match[1]);
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (handle: string) => {
    const replacer = (text: string) =>
      text.replace(/(?:^|\s)@([a-zA-Z0-9_.-]*)$/, (m) =>
        m.startsWith(" ") ? ` @${handle} ` : `@${handle} `
      );
    if (mentionTarget === "new") {
      setNewComment((prev) => replacer(prev));
    } else {
      setReplyText((prev) => replacer(prev));
    }
    setMentionQuery(null);
  };

  const refreshCaptcha = async () => {
    try {
      const { data } = await axiosInstance.get("/comment/captcha/challenge");
      setCaptchaData(data);
      setCaptchaAnswer("");
    } catch {
      toast.error("Could not refresh CAPTCHA.");
    }
  };

  const submitCommentPayload = async ({
    body,
    parentCommentId = null,
    replyToUsername = null,
    mode,
  }: {
    body: string;
    parentCommentId?: string | null;
    replyToUsername?: string | null;
    mode: "new" | "reply";
  }) => {
    if (!user) {
      setIsSignInModalOpen(true);
      return;
    }
    if (!body.trim() || !videoId) return;

    setIsSubmitting(true);
    if (mode === "new") setComposerError(null);
    else setReplyError(null);

    try {
      const { data } = await axiosInstance.post("/comment/postcomment", {
        videoid: videoId,
        commentbody: body,
        parentCommentId,
        replyToUsername,
        ...(captchaData
          ? {
              captchaToken: captchaData.captchaToken,
              captchaAnswer,
            }
          : {}),
      });

      if (data?.comment) {
        setCaptchaData(null);
        setCaptchaAnswer("");
        if (mode === "new") {
          setNewComment("");
        } else {
          setReplyingToId(null);
          setReplyText("");
          setReplyToUser("");
        }
        toast.success(mode === "reply" ? "Reply posted!" : "Comment posted!");
        await loadComments();
      }
    } catch (error: any) {
      const resp = error?.response?.data;
      const msg = resp?.message || "Could not post comment.";
      if (resp?.requiresCaptcha && resp?.captcha) {
        setPendingSubmitMode(mode);
        setCaptchaData(resp.captcha);
        setCaptchaAnswer("");
      }
      if (mode === "new") setComposerError(msg);
      else setReplyError(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReact = async (commentId: string, type: "like" | "dislike") => {
    if (!user) {
      setIsSignInModalOpen(true);
      return;
    }
    try {
      const { data } = await axiosInstance.post(`/comment/${commentId}/react`, {
        type,
      });
      if (data?.data) {
        updateCommentInTree(data.data);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update reaction.");
    }
  };

  const updateCommentInTree = (updated: CommentItem) => {
    setComments((prev) =>
      prev.map((c) => {
        if (c._id === updated._id) {
          return { ...c, ...updated, replies: c.replies };
        }
        if (c.replies?.some((r) => r._id === updated._id)) {
          return {
            ...c,
            replies: c.replies.map((r) =>
              r._id === updated._id ? { ...r, ...updated } : r
            ),
          };
        }
        return c;
      })
    );
  };

  const handleEditStart = (comment: CommentItem) => {
    setEditingCommentId(comment._id);
    setEditingVersion(comment.editVersion || 1);
    setEditText(comment.commentbody);
  };

  const handleUpdateComment = async () => {
    if (!editText.trim() || !editingCommentId) return;
    try {
      const { data } = await axiosInstance.put(
        `/comment/editcomment/${editingCommentId}`,
        {
          commentbody: editText,
          expectedVersion: editingVersion,
        }
      );
      if (data?.data) {
        updateCommentInTree(data.data);
        setEditingCommentId(null);
        setEditText("");
        setTranslatedView((prev) => {
          const copy = { ...prev };
          delete copy[editingCommentId];
          return copy;
        });
        toast.success("Comment updated.");
      }
    } catch (error: any) {
      const resp = error?.response?.data;
      if (error?.response?.status === 409 && resp?.conflict && resp?.latestComment) {
        updateCommentInTree(resp.latestComment);
        setEditingVersion(resp.latestComment.editVersion || 1);
        setEditText(resp.latestComment.commentbody);
        toast.error(resp.message);
        return;
      }
      toast.error(resp?.message || "Failed to update comment.");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      const { data } = await axiosInstance.delete(`/comment/deletecomment/${id}`);
      if (data?.comment) {
        toast.success(
          data.preservedThread
            ? "Comment deleted; existing replies preserved."
            : "Comment deleted."
        );
        await loadComments();
      }
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Failed to delete comment.");
    }
  };

  const handleTranslate = async (comment: CommentItem) => {
    const existing = translatedView[comment._id];
    if (
      existing?.showTranslated &&
      existing?.targetLang === preferredLang &&
      existing?.text
    ) {
      setTranslatedView((prev) => ({
        ...prev,
        [comment._id]: { ...prev[comment._id], showTranslated: false },
      }));
      return;
    }

    setTranslatedView((prev) => ({
      ...prev,
      [comment._id]: {
        loading: true,
        error: null,
        targetLang: preferredLang,
      },
    }));

    try {
      const { data } = await axiosInstance.post(
        `/comment/${comment._id}/translate`,
        {
          targetLang: preferredLang,
          savePreference: Boolean(user),
        }
      );

      if (data?.success) {
        setTranslatedView((prev) => ({
          ...prev,
          [comment._id]: {
            text: data.translatedText,
            targetLang: preferredLang,
            sourceLanguage: data.sourceLanguage,
            loading: false,
            error: null,
            showTranslated: true,
          },
        }));
      } else {
        setTranslatedView((prev) => ({
          ...prev,
          [comment._id]: {
            loading: false,
            error: data?.message || "Translation unavailable.",
            showTranslated: false,
          },
        }));
      }
    } catch (err: any) {
      const msg =
        err?.response?.data?.message ||
        "Translation service is unavailable. Showing original comment.";
      setTranslatedView((prev) => ({
        ...prev,
        [comment._id]: {
          loading: false,
          error: msg,
          showTranslated: false,
        },
      }));
    }
  };

  const handleOpenReport = (comment: CommentItem) => {
    if (!user) {
      setIsSignInModalOpen(true);
      return;
    }
    setReportingComment(comment);
    setReportReason("spam");
    setReportDetails("");
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingComment) return;
    setIsReporting(true);
    try {
      const { data } = await axiosInstance.post(
        `/comment/${reportingComment._id}/report`,
        {
          reason: reportReason,
          details: reportDetails,
        }
      );
      if (data?.data) {
        updateCommentInTree(data.data);
      }
      toast.success(data?.message || "Comment flagged for administrator review.");
      setReportingComment(null);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Could not submit report.");
    } finally {
      setIsReporting(false);
    }
  };

  const preferredLangLabel = useMemo(
    () => LANGUAGES.find((l) => l.code === preferredLang)?.name || preferredLang,
    [preferredLang]
  );

  const renderSingleComment = (comment: CommentItem, isReply = false) => {
    const tState = translatedView[comment._id];
    const isShowingTranslated = Boolean(
      tState?.showTranslated && tState?.text && !comment.isDeleted
    );
    const activeBody = isShowingTranslated
      ? tState!.text!
      : comment.commentbody;

    return (
      <div
        key={comment._id}
        className={`flex gap-3 ${
          isReply
            ? "ml-10 sm:ml-12 pl-3 border-l-2 border-border pt-2"
            : "p-3 rounded-xl border border-border/60 bg-card/50"
        }`}
      >
        <Avatar className={isReply ? "w-8 h-8 shrink-0" : "w-10 h-10 shrink-0"}>
          <AvatarImage src={comment.userImage || ""} />
          <AvatarFallback>
            {(comment.usercommented?.[0] || "U").toUpperCase()}
          </AvatarFallback>
        </Avatar>

        <div className="flex-1 min-w-0 space-y-1.5">
          {/* Author, Handle, Location, Date/Time, Edited status */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span className="font-semibold text-sm text-foreground">
              {comment.usercommented}
            </span>
            {comment.userHandle && !comment.isDeleted && (
              <span className="text-muted-foreground">@{comment.userHandle}</span>
            )}
            {comment.userLocation &&
              comment.userLocation !== "Unknown" &&
              !comment.isDeleted && (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <MapPin className="w-3 h-3" />
                  {comment.userLocation}
                </span>
              )}
            <span
              className="inline-flex items-center gap-1 text-muted-foreground"
              title={formatDateTime(comment.commentedon)}
            >
              <Clock className="w-3 h-3" />
              {formatDateTime(comment.commentedon)} (
              {formatDistanceToNow(new Date(comment.commentedon), {
                addSuffix: true,
              })}
              )
            </span>
            {comment.isEdited && !comment.isDeleted && (
              <span
                className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[11px] font-medium"
                title={
                  comment.editedAt
                    ? `Edited on ${formatDateTime(comment.editedAt)}`
                    : "Edited"
                }
              >
                Edited
              </span>
            )}
            {comment.originalLanguage && !comment.isDeleted && (
              <span className="px-1.5 py-0.5 rounded bg-muted/70 text-muted-foreground text-[10px] uppercase font-mono">
                {comment.originalLanguage}
              </span>
            )}
            {comment.isFlagged && !comment.isDeleted && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 text-[10px] font-semibold">
                <Flag className="w-2.5 h-2.5" />
                Flagged for review
              </span>
            )}
          </div>

          {/* Comment Body or Edit Box */}
          {editingCommentId === comment._id ? (
            <div className="space-y-2 pt-1">
              <Textarea
                value={editText}
                onChange={(e) => setEditText(e.target.value)}
                rows={3}
              />
              <div className="flex gap-2 justify-end">
                <Button
                  size="sm"
                  onClick={handleUpdateComment}
                  disabled={!editText.trim()}
                >
                  Save Changes
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingCommentId(null);
                    setEditText("");
                  }}
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              <p
                className={`text-sm whitespace-pre-wrap break-words ${
                  comment.isDeleted || comment.moderationStatus === "removed"
                    ? "italic text-muted-foreground"
                    : "text-foreground"
                }`}
              >
                {renderBodyWithMentions(activeBody)}
              </p>

              {isShowingTranslated && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Languages className="w-3 h-3" />
                  Translated from {tState?.sourceLanguage?.toUpperCase() || "auto"} to{" "}
                  {preferredLangLabel}
                </p>
              )}

              {tState?.error && (
                <div className="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded px-2.5 py-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{tState.error}</span>
                  <button
                    type="button"
                    onClick={() => handleTranslate(comment)}
                    className="underline font-semibold ml-auto cursor-pointer"
                  >
                    Retry
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Action Toolbar */}
          {!comment.isDeleted && comment.moderationStatus !== "removed" && (
            <div className="flex flex-wrap items-center gap-1 sm:gap-2 pt-1 text-xs text-muted-foreground">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleReact(comment._id, "like")}
                className={`h-7 px-2 gap-1 ${
                  comment.userHasLiked
                    ? "text-blue-600 dark:text-blue-400 font-semibold"
                    : ""
                }`}
              >
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>{comment.likeCount}</span>
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleReact(comment._id, "dislike")}
                className={`h-7 px-2 gap-1 ${
                  comment.userHasDisliked
                    ? "text-red-600 dark:text-red-400 font-semibold"
                    : ""
                }`}
              >
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>{comment.dislikeCount}</span>
              </Button>

              {!isReply && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (!user) {
                      setIsSignInModalOpen(true);
                      return;
                    }
                    setReplyingToId(comment._id);
                    setReplyToUser(comment.userHandle || comment.usercommented);
                    setReplyText(
                      comment.userHandle ? `@${comment.userHandle} ` : ""
                    );
                    setReplyError(null);
                  }}
                  className="h-7 px-2 gap-1"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Reply</span>
                </Button>
              )}

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => handleTranslate(comment)}
                disabled={tState?.loading}
                className="h-7 px-2 gap-1"
              >
                <Languages className="w-3.5 h-3.5" />
                <span>
                  {tState?.loading
                    ? "Translating..."
                    : isShowingTranslated
                    ? "Show Original"
                    : `Translate (${preferredLang.toUpperCase()})`}
                </span>
              </Button>

              {comment.canEdit && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleEditStart(comment)}
                  className="h-7 px-2 gap-1"
                  title={`Editable for ${Math.ceil(
                    (comment.editRemainingSeconds || 0) / 60
                  )} more min`}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </Button>
              )}

              {comment.canDelete && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(comment._id)}
                  className="h-7 px-2 gap-1 text-red-600 dark:text-red-400"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete</span>
                </Button>
              )}

              {user?._id !== comment.userid && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={comment.userHasReported}
                  onClick={() => handleOpenReport(comment)}
                  className="h-7 px-2 gap-1 ml-auto"
                >
                  <Flag className="w-3.5 h-3.5" />
                  <span>{comment.userHasReported ? "Reported" : "Report"}</span>
                </Button>
              )}
            </div>
          )}

          {/* Inline Reply Composer */}
          {!isReply && replyingToId === comment._id && (
            <div className="pt-2 space-y-2 relative">
              <Textarea
                rows={2}
                placeholder={`Reply to ${replyToUser}... (use @username to mention)`}
                value={replyText}
                onChange={(e) =>
                  handleTextChangeWithMentions(e.target.value, "reply")
                }
              />

              {mentionQuery !== null &&
                mentionTarget === "reply" &&
                mentionSuggestions.length > 0 && (
                  <div className="rounded-lg border border-border bg-popover text-popover-foreground shadow-md p-1 space-y-0.5 max-w-xs z-20">
                    {mentionSuggestions.map((m) => (
                      <button
                        key={m.userHandle}
                        type="button"
                        onClick={() => insertMention(m.userHandle)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded hover:bg-muted text-left cursor-pointer"
                      >
                        <Avatar className="w-5 h-5">
                          <AvatarImage src={m.image || ""} />
                          <AvatarFallback>{m.name[0]}</AvatarFallback>
                        </Avatar>
                        <span className="font-medium truncate">{m.name}</span>
                        <span className="text-muted-foreground ml-auto">
                          @{m.userHandle}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

              {replyError && (
                <p className="text-xs text-red-600 dark:text-red-400">
                  {replyError}
                </p>
              )}

              {captchaData && pendingSubmitMode === "reply" && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                    <span>{captchaData.question}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={refreshCaptcha}
                      className="h-6 px-2 text-xs gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> New
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <img
                      src={captchaData.svgDataUrl}
                      alt="CAPTCHA challenge"
                      className="h-10 rounded border border-border"
                    />
                    <Input
                      type="text"
                      placeholder="Answer"
                      value={captchaAnswer}
                      onChange={(e) => setCaptchaAnswer(e.target.value)}
                      className="w-28"
                    />
                  </div>
                </div>
              )}

              <div className="flex gap-2 justify-end">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setReplyingToId(null);
                    setReplyText("");
                    setReplyError(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!replyText.trim() || isSubmitting}
                  onClick={() =>
                    submitCommentPayload({
                      body: replyText,
                      parentCommentId: comment._id,
                      replyToUsername: replyToUser,
                      mode: "reply",
                    })
                  }
                >
                  {isSubmitting ? "Posting..." : "Reply"}
                </Button>
              </div>
            </div>
          )}

          {/* Nested Replies (preserved even if parent is deleted) */}
          {!isReply && comment.replies && comment.replies.length > 0 && (
            <div className="pt-2 space-y-2">
              {comment.replies.map((reply) => renderSingleComment(reply, true))}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Controls: Count, Sort, Translation Language, Moderation Link */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 border-b border-border">
        <div className="flex items-center gap-3">
          <h2 className="text-xl font-semibold">{totalCount} Comments</h2>
          {user && (
            <Link
              href={`/moderation?videoId=${videoId}`}
              className="inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full bg-muted hover:bg-accent text-muted-foreground hover:text-foreground transition"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Moderation Logs
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <ArrowUpDown className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              aria-label="Sort comments"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="rounded-md border border-border bg-background text-foreground px-2.5 py-1.5 text-xs"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="most_liked">Most liked</option>
              <option value="most_relevant">Most relevant</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <Languages className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              aria-label="Preferred translation language"
              value={preferredLang}
              onChange={(e) => setPreferredLang(e.target.value)}
              className="rounded-md border border-border bg-background text-foreground px-2.5 py-1.5 text-xs"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  Translate to: {lang.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Comment Composer */}
      {user ? (
        <div className="flex gap-3">
          <Avatar className="w-10 h-10 shrink-0">
            <AvatarImage src={user.image || ""} />
            <AvatarFallback>{user.name?.[0] || "U"}</AvatarFallback>
          </Avatar>
          <div className="flex-1 space-y-2 relative">
            <Textarea
              ref={newTextareaRef}
              placeholder="Write a comment in any language... Use @username to mention someone"
              value={newComment}
              onChange={(e: any) =>
                handleTextChangeWithMentions(e.target.value, "new")
              }
              className="min-h-[80px] resize-none"
            />

            {/* @Mention Autocomplete Dropdown */}
            {mentionQuery !== null &&
              mentionTarget === "new" &&
              mentionSuggestions.length > 0 && (
                <div className="rounded-lg border border-border bg-popover text-popover-foreground shadow-lg p-1 space-y-0.5 max-w-xs z-20">
                  <p className="px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
                    Mention User
                  </p>
                  {mentionSuggestions.map((m) => (
                    <button
                      key={m.userHandle}
                      type="button"
                      onClick={() => insertMention(m.userHandle)}
                      className="w-full flex items-center gap-2 px-2 py-1.5 text-xs rounded hover:bg-muted text-left cursor-pointer"
                    >
                      <Avatar className="w-5 h-5">
                        <AvatarImage src={m.image || ""} />
                        <AvatarFallback>{m.name[0]}</AvatarFallback>
                      </Avatar>
                      <span className="font-medium truncate">{m.name}</span>
                      <span className="text-muted-foreground ml-auto">
                        @{m.userHandle}
                      </span>
                    </button>
                  ))}
                </div>
              )}

            {composerError && (
              <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400 bg-red-500/10 border border-red-500/30 rounded-md px-3 py-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{composerError}</span>
              </div>
            )}

            {/* CAPTCHA Challenge after repeated posting attempts */}
            {captchaData && pendingSubmitMode === "new" && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                  <span>{captchaData.question}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={refreshCaptcha}
                    className="h-6 px-2 text-xs gap-1"
                  >
                    <RefreshCw className="w-3 h-3" /> New CAPTCHA
                  </Button>
                </div>
                <div className="flex items-center gap-3">
                  <img
                    src={captchaData.svgDataUrl}
                    alt="CAPTCHA challenge"
                    className="h-11 rounded border border-border"
                  />
                  <Input
                    type="text"
                    placeholder="Enter answer"
                    value={captchaAnswer}
                    onChange={(e) => setCaptchaAnswer(e.target.value)}
                    className="w-36"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-muted-foreground">
                Edit &amp; delete available for 15 minutes after posting.
              </span>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setNewComment("");
                    setComposerError(null);
                  }}
                  disabled={!newComment.trim()}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    submitCommentPayload({
                      body: newComment,
                      mode: "new",
                    })
                  }
                  disabled={!newComment.trim() || isSubmitting}
                >
                  {isSubmitting ? "Checking..." : "Comment"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-muted/30 p-4 flex items-center justify-between gap-3 text-sm">
          <span className="text-muted-foreground">
            Sign in to post comments, translate, react, or report inappropriate content.
          </span>
          <Button size="sm" onClick={() => setIsSignInModalOpen(true)}>
            Sign in
          </Button>
        </div>
      )}

      {/* Comments List */}
      {loading ? (
        <div className="text-sm text-muted-foreground py-4">
          Loading comments...
        </div>
      ) : comments.length === 0 ? (
        <p className="text-sm text-muted-foreground italic py-4">
          No comments yet. Be the first to comment!
        </p>
      ) : (
        <div className="space-y-4">
          {comments.map((comment) => renderSingleComment(comment, false))}
        </div>
      )}

      {/* Report Comment Dialog */}
      <Dialog
        open={Boolean(reportingComment)}
        onOpenChange={(open) => {
          if (!open) setReportingComment(null);
        }}
      >
        <DialogContent className="sm:max-w-md bg-card text-card-foreground border border-border">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Flag className="w-5 h-5 text-red-600" />
              Report Comment
            </DialogTitle>
            <DialogDescription>
              Flagged comments are sent to administrators for review rather than removed automatically.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmitReport} className="space-y-4">
            <div className="space-y-2">
              {REPORT_REASONS.map((r) => (
                <label
                  key={r.id}
                  className="flex items-center gap-2.5 p-2 rounded-lg border border-border hover:bg-muted/40 cursor-pointer text-sm"
                >
                  <input
                    type="radio"
                    name="reportReason"
                    value={r.id}
                    checked={reportReason === r.id}
                    onChange={() => setReportReason(r.id)}
                    className="accent-red-600"
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground">
                Additional context (optional)
              </label>
              <Textarea
                rows={2}
                placeholder="Provide details for the moderator..."
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setReportingComment(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isReporting}
                className="bg-red-600 hover:bg-red-700 text-white"
              >
                {isReporting ? "Submitting..." : "Submit Report"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
