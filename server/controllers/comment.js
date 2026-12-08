import mongoose from "mongoose";
import Comment from "../Models/Comment.js";
import CommentReport from "../Models/CommentReport.js";
import CommentModerationLog from "../Models/CommentModerationLog.js";
import User from "../Models/Auth.js";
import Video from "../Models/Video.js";
import { resolveLocationFromRequest } from "../utils/ipGeo.js";
import {
  checkMaliciousLinks,
  checkProfanity,
  checkRateLimitAndCaptcha,
  checkSpecialCharsOrEmojiSpam,
  createUserHandle,
  detectLanguageFromText,
  extractMentions,
  generateCaptchaChallenge,
  normalizeCommentText,
} from "../utils/commentModeration.js";
import {
  SUPPORTED_LANGUAGES,
  TranslationUnavailableError,
  translateText,
} from "../services/translationService.js";

export const EDIT_DELETE_LIMIT_MINUTES =
  Number(process.env.COMMENT_EDIT_LIMIT_MINUTES) || 15;

const logModerationEvent = async ({
  userId = null,
  username = "Unknown",
  videoid = null,
  commentId = null,
  action,
  reason,
  contentSnippet = "",
  ipAddress = "",
  metadata = {},
}) => {
  try {
    await CommentModerationLog.create({
      userId,
      username,
      videoid,
      commentId,
      action,
      reason,
      contentSnippet: String(contentSnippet || "").slice(0, 200),
      ipAddress,
      metadata,
    });
  } catch (err) {
    console.error("Failed to write moderation log:", err.message);
  }
};

const formatUserLocation = (geo, userDoc) => {
  const isLocalFallback =
    !geo ||
    geo.city === "Local Network" ||
    geo.city === "Unknown" ||
    geo.country === "Localhost";

  if (!isLocalFallback) {
    return [geo.city, geo.state, geo.country]
      .filter((v) => v && v !== "Unknown")
      .join(", ");
  }

  if (
    userDoc?.lastLoginCity &&
    userDoc.lastLoginCity !== "Local Network" &&
    userDoc.lastLoginCity !== "Unknown"
  ) {
    return [
      userDoc.lastLoginCity,
      userDoc.lastLoginState,
      userDoc.lastLoginCountry,
    ]
      .filter((v) => v && v !== "Unknown")
      .join(", ");
  }

  return geo?.city === "Local Network" ? "Local Network" : "Unknown";
};

const serializeComment = (doc, viewerUserId = null, reportedCommentIds = new Set()) => {
  const c = doc.toObject ? doc.toObject() : { ...doc };
  const now = Date.now();
  const createdMs = new Date(c.commentedon || c.createdAt).getTime();
  const limitMs = EDIT_DELETE_LIMIT_MINUTES * 60 * 1000;
  const remainingMs = Math.max(0, createdMs + limitMs - now);
  const isAuthor = Boolean(
    viewerUserId && String(c.userid) === String(viewerUserId)
  );
  const withinWindow = remainingMs > 0;
  const activeState = !c.isDeleted && c.moderationStatus !== "removed";

  const likesArr = Array.isArray(c.likes) ? c.likes.map(String) : [];
  const dislikesArr = Array.isArray(c.dislikes) ? c.dislikes.map(String) : [];
  const viewerStr = viewerUserId ? String(viewerUserId) : null;

  let displayBody = c.commentbody;
  if (c.isDeleted) {
    displayBody = "[This comment was deleted by the author]";
  } else if (c.moderationStatus === "removed") {
    displayBody = "[This comment was removed by a moderator]";
  }

  const translationsObj =
    c.translations instanceof Map
      ? Object.fromEntries(c.translations.entries())
      : c.translations || {};

  return {
    _id: String(c._id),
    userid: String(c.userid),
    videoid: String(c.videoid),
    parentCommentId: c.parentCommentId ? String(c.parentCommentId) : null,
    replyToUsername: c.replyToUsername || null,
    commentbody: displayBody,
    usercommented: c.isDeleted ? "Deleted User" : c.usercommented,
    userHandle: c.isDeleted ? "" : c.userHandle || createUserHandle(c.usercommented),
    userImage: c.isDeleted ? "" : c.userImage || "",
    userLocation: c.isDeleted ? "" : c.userLocation || "Unknown",
    originalLanguage: c.originalLanguage || "en",
    detectedLanguageName: c.detectedLanguageName || "English",
    translations: translationsObj,
    mentions: c.mentions || [],
    likeCount: c.likeCount ?? likesArr.length,
    dislikeCount: c.dislikeCount ?? dislikesArr.length,
    replyCount: c.replyCount || 0,
    userHasLiked: viewerStr ? likesArr.includes(viewerStr) : false,
    userHasDisliked: viewerStr ? dislikesArr.includes(viewerStr) : false,
    userHasReported: reportedCommentIds.has(String(c._id)),
    isEdited: Boolean(c.isEdited),
    editedAt: c.editedAt || null,
    editVersion: c.editVersion || 1,
    editHistoryCount: Array.isArray(c.editHistory) ? c.editHistory.length : 0,
    isDeleted: Boolean(c.isDeleted),
    isFlagged: Boolean(c.isFlagged),
    reportCount: c.reportCount || 0,
    moderationStatus: c.moderationStatus || "active",
    commentedon: c.commentedon,
    canEdit: isAuthor && withinWindow && activeState,
    canDelete: isAuthor && withinWindow && activeState,
    editRemainingSeconds: isAuthor && activeState ? Math.ceil(remainingMs / 1000) : 0,
  };
};

export const getCaptchaChallenge = async (req, res) => {
  try {
    const captcha = generateCaptchaChallenge(req.auth.userId);
    return res.status(200).json(captcha);
  } catch (error) {
    console.error("Captcha generation error:", error);
    return res.status(500).json({ message: "Failed to generate CAPTCHA" });
  }
};

export const getSupportedLanguages = async (_req, res) => {
  return res.status(200).json({ languages: SUPPORTED_LANGUAGES });
};

export const postcomment = async (req, res) => {
  const userId = req.auth.userId;
  const {
    videoid,
    commentbody,
    parentCommentId = null,
    replyToUsername = null,
    captchaToken,
    captchaAnswer,
  } = req.body;

  if (!videoid || !mongoose.Types.ObjectId.isValid(videoid)) {
    return res.status(400).json({ message: "Valid video ID is required." });
  }

  try {
    const [userDoc, geo] = await Promise.all([
      User.findById(userId),
      resolveLocationFromRequest(req),
    ]);

    if (!userDoc) {
      return res.status(404).json({ message: "User account not found." });
    }

    const username = userDoc.name || userDoc.channelname || userDoc.email.split("@")[0];
    const ipAddress = geo?.ipAddress || "";

    // 1. Special characters / emoji / length check
    const charCheck = checkSpecialCharsOrEmojiSpam(commentbody);
    if (charCheck.blocked) {
      await logModerationEvent({
        userId,
        username,
        videoid,
        action: "blocked_special_chars",
        reason: charCheck.reason,
        contentSnippet: commentbody,
        ipAddress,
      });
      return res.status(400).json({ message: charCheck.reason });
    }

    // 2. Malicious / external link check
    const linkCheck = checkMaliciousLinks(commentbody);
    if (linkCheck.blocked) {
      await logModerationEvent({
        userId,
        username,
        videoid,
        action: "blocked_malicious_link",
        reason: linkCheck.reason,
        contentSnippet: commentbody,
        ipAddress,
      });
      return res.status(400).json({ message: linkCheck.reason });
    }

    // 3. Profanity / abusive language filter
    const profanityCheck = checkProfanity(commentbody);
    if (profanityCheck.blocked) {
      await logModerationEvent({
        userId,
        username,
        videoid,
        action: "blocked_profanity",
        reason: profanityCheck.reason,
        contentSnippet: commentbody,
        ipAddress,
        metadata: { matchedTerm: profanityCheck.matchedTerm },
      });
      return res.status(400).json({ message: profanityCheck.reason });
    }

    // 4. Duplicate comment check (within last 15 minutes for this user)
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
    const normalizedInput = normalizeCommentText(commentbody);
    const recentUserComments = await Comment.find({
      userid: userId,
      isDeleted: false,
      commentedon: { $gte: fifteenMinAgo },
    })
      .select("commentbody")
      .lean();

    const hasDuplicate = recentUserComments.some(
      (c) => normalizeCommentText(c.commentbody) === normalizedInput
    );
    if (hasDuplicate) {
      const reason =
        "Duplicate comment detected. You recently posted this exact comment.";
      await logModerationEvent({
        userId,
        username,
        videoid,
        action: "blocked_duplicate",
        reason,
        contentSnippet: commentbody,
        ipAddress,
      });
      return res.status(409).json({ message: reason });
    }

    // 5. Rate limiting & CAPTCHA after repeated posting attempts
    const twoMinAgo = new Date(Date.now() - 2 * 60 * 1000);
    const recentDbCount = await Comment.countDocuments({
      userid: userId,
      commentedon: { $gte: twoMinAgo },
    });

    const rateCheck = checkRateLimitAndCaptcha({
      userId,
      recentDbCount,
      captchaToken,
      captchaAnswer,
    });
    if (!rateCheck.allowed) {
      await logModerationEvent({
        userId,
        username,
        videoid,
        action: rateCheck.action,
        reason: rateCheck.reason,
        contentSnippet: commentbody,
        ipAddress,
      });
      return res.status(rateCheck.status).json({
        message: rateCheck.reason,
        requiresCaptcha: Boolean(rateCheck.requiresCaptcha),
        captcha: rateCheck.captcha || null,
      });
    }

    // 6. Validate parentCommentId if replying
    let parentDoc = null;
    if (parentCommentId) {
      if (!mongoose.Types.ObjectId.isValid(parentCommentId)) {
        return res.status(400).json({ message: "Invalid parent comment ID." });
      }
      parentDoc = await Comment.findById(parentCommentId);
      if (!parentDoc) {
        return res.status(404).json({ message: "Parent comment not found." });
      }
      if (parentDoc.isDeleted || parentDoc.moderationStatus === "removed") {
        return res.status(400).json({
          message: "Cannot reply to a deleted or removed comment.",
        });
      }
    }

    const lang = detectLanguageFromText(commentbody);
    const mentions = extractMentions(commentbody);
    const userHandle = createUserHandle(username, userDoc.email);
    const userLocation = formatUserLocation(geo, userDoc);

    const created = await Comment.create({
      userid: userId,
      videoid,
      parentCommentId: parentDoc ? parentDoc._id : null,
      replyToUsername: replyToUsername || null,
      commentbody: commentbody.trim(),
      usercommented: username,
      userHandle,
      userImage: userDoc.image || "",
      userLocation,
      originalLanguage: lang.code,
      detectedLanguageName: lang.name,
      mentions,
      commentedon: new Date(),
    });

    if (parentDoc) {
      await Comment.updateOne(
        { _id: parentDoc._id },
        { $inc: { replyCount: 1 } }
      );
    }

    return res.status(201).json({
      comment: true,
      data: serializeComment(created, userId),
    });
  } catch (error) {
    console.error("Error posting comment:", error);
    return res.status(500).json({ message: "Failed to post comment." });
  }
};

export const getallComment = async (req, res) => {
  const { videoId } = req.params;
  const { sort = "newest" } = req.query;
  const viewerUserId = req.auth?.userId || null;

  if (!mongoose.Types.ObjectId.isValid(videoId)) {
    return res.status(400).json({ message: "Invalid video ID" });
  }

  try {
    const allDocs = await Comment.find({ videoid: videoId }).lean();

    let reportedCommentIds = new Set();
    if (viewerUserId) {
      const myReports = await CommentReport.find({
        videoid: videoId,
        reporterId: viewerUserId,
      })
        .select("commentId")
        .lean();
      reportedCommentIds = new Set(myReports.map((r) => String(r.commentId)));
    }

    // Group replies by parentCommentId
    const repliesMap = new Map();
    const topLevelDocs = [];

    for (const doc of allDocs) {
      if (doc.parentCommentId) {
        // Hide deleted/removed child replies unless they somehow have nested items (we support 1 level nesting cleanly)
        if (doc.isDeleted || doc.moderationStatus === "removed") {
          continue;
        }
        const key = String(doc.parentCommentId);
        if (!repliesMap.has(key)) repliesMap.set(key, []);
        repliesMap.get(key).push(doc);
      } else {
        topLevelDocs.push(doc);
      }
    }

    // Filter top-level: keep deleted/removed parents ONLY if they still have visible replies
    const visibleTopLevel = topLevelDocs.filter((doc) => {
      const childReplies = repliesMap.get(String(doc._id)) || [];
      if (doc.isDeleted || doc.moderationStatus === "removed") {
        return childReplies.length > 0;
      }
      return true;
    });

    // Build serialized threads
    const threads = visibleTopLevel.map((parent) => {
      const rawReplies = (repliesMap.get(String(parent._id)) || []).sort(
        (a, b) => new Date(a.commentedon).getTime() - new Date(b.commentedon).getTime()
      );
      const serializedParent = serializeComment(
        parent,
        viewerUserId,
        reportedCommentIds
      );
      serializedParent.replyCount = rawReplies.length;
      serializedParent.replies = rawReplies.map((r) =>
        serializeComment(r, viewerUserId, reportedCommentIds)
      );
      return serializedParent;
    });

    // Sort top-level threads
    threads.sort((a, b) => {
      if (sort === "oldest") {
        return new Date(a.commentedon).getTime() - new Date(b.commentedon).getTime();
      }
      if (sort === "most_liked") {
        if (b.likeCount !== a.likeCount) return b.likeCount - a.likeCount;
        return new Date(b.commentedon).getTime() - new Date(a.commentedon).getTime();
      }
      if (sort === "most_relevant") {
        const ageHoursA = Math.max(
          1,
          (Date.now() - new Date(a.commentedon).getTime()) / 3600000
        );
        const ageHoursB = Math.max(
          1,
          (Date.now() - new Date(b.commentedon).getTime()) / 3600000
        );
        const scoreA =
          a.likeCount * 2 +
          a.replyCount * 1.5 -
          a.dislikeCount * 0.5 -
          (a.isFlagged ? 4 : 0) +
          10 / Math.sqrt(ageHoursA);
        const scoreB =
          b.likeCount * 2 +
          b.replyCount * 1.5 -
          b.dislikeCount * 0.5 -
          (b.isFlagged ? 4 : 0) +
          10 / Math.sqrt(ageHoursB);
        return scoreB - scoreA;
      }
      // newest (default)
      return new Date(b.commentedon).getTime() - new Date(a.commentedon).getTime();
    });

    // Collect active thread participants for @mention autocomplete
    const participantMap = new Map();
    for (const doc of allDocs) {
      if (!doc.isDeleted && doc.moderationStatus !== "removed" && doc.usercommented) {
        const handle = doc.userHandle || createUserHandle(doc.usercommented);
        if (!participantMap.has(handle)) {
          participantMap.set(handle, {
            _id: String(doc.userid),
            name: doc.usercommented,
            userHandle: handle,
            image: doc.userImage || "",
          });
        }
      }
    }

    const totalCount = threads.reduce(
      (sum, t) => sum + (t.isDeleted || t.moderationStatus === "removed" ? 0 : 1) + t.replies.length,
      0
    );

    return res.status(200).json({
      comments: threads,
      totalCount,
      sort,
      editWindowMinutes: EDIT_DELETE_LIMIT_MINUTES,
      participants: Array.from(participantMap.values()),
    });
  } catch (error) {
    console.error("Error fetching comments:", error);
    return res.status(500).json({ message: "Failed to load comments." });
  }
};

export const editcomment = async (req, res) => {
  const { id: _id } = req.params;
  const { commentbody, expectedVersion } = req.body;
  const userId = req.auth.userId;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found." });
  }

  try {
    const existing = await Comment.findById(_id);
    if (!existing) {
      return res.status(404).json({ message: "Comment not found." });
    }

    if (String(existing.userid) !== String(userId)) {
      return res
        .status(403)
        .json({ message: "You can only edit your own comments." });
    }

    if (existing.isDeleted || existing.moderationStatus === "removed") {
      return res
        .status(400)
        .json({ message: "Deleted or removed comments cannot be edited." });
    }

    // Enforce time limit for editing
    const elapsedMs =
      Date.now() - new Date(existing.commentedon || existing.createdAt).getTime();
    if (elapsedMs > EDIT_DELETE_LIMIT_MINUTES * 60 * 1000) {
      return res.status(403).json({
        message: `Comments can only be edited within ${EDIT_DELETE_LIMIT_MINUTES} minutes of posting.`,
      });
    }

    // Handle simultaneous edit conflicts (optimistic concurrency control)
    if (
      expectedVersion !== undefined &&
      Number(expectedVersion) !== Number(existing.editVersion || 1)
    ) {
      return res.status(409).json({
        conflict: true,
        message:
          "This comment was modified in another session. Please review the latest version before saving.",
        latestComment: serializeComment(existing, userId),
      });
    }

    // Run moderation checks on updated text
    const charCheck = checkSpecialCharsOrEmojiSpam(commentbody);
    if (charCheck.blocked) {
      return res.status(400).json({ message: charCheck.reason });
    }
    const linkCheck = checkMaliciousLinks(commentbody);
    if (linkCheck.blocked) {
      return res.status(400).json({ message: linkCheck.reason });
    }
    const profanityCheck = checkProfanity(commentbody);
    if (profanityCheck.blocked) {
      return res.status(400).json({ message: profanityCheck.reason });
    }

    const now = new Date();
    const prevBody = existing.commentbody;
    const prevVersion = existing.editVersion || 1;
    const lang = detectLanguageFromText(commentbody);

    const updated = await Comment.findOneAndUpdate(
      { _id, editVersion: prevVersion, isDeleted: false },
      {
        $push: {
          editHistory: {
            previousBody: prevBody,
            editedAt: now,
            editedBy: userId,
            version: prevVersion,
          },
        },
        $set: {
          commentbody: commentbody.trim(),
          isEdited: true,
          editedAt: now,
          editVersion: prevVersion + 1,
          originalLanguage: lang.code,
          detectedLanguageName: lang.name,
          mentions: extractMentions(commentbody),
          translations: {},
        },
      },
      { new: true }
    );

    if (!updated) {
      const latest = await Comment.findById(_id);
      return res.status(409).json({
        conflict: true,
        message:
          "Simultaneous edit detected. Please reload the latest comment before saving.",
        latestComment: latest ? serializeComment(latest, userId) : null,
      });
    }

    await logModerationEvent({
      userId,
      username: existing.usercommented,
      videoid: existing.videoid,
      commentId: existing._id,
      action: "comment_edited",
      reason: "User edited their comment",
      contentSnippet: commentbody,
    });

    return res.status(200).json({
      success: true,
      data: serializeComment(updated, userId),
    });
  } catch (error) {
    console.error("Error editing comment:", error);
    return res.status(500).json({ message: "Failed to edit comment." });
  }
};

export const deletecomment = async (req, res) => {
  const { id: _id } = req.params;
  const userId = req.auth.userId;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found." });
  }

  try {
    const [existing, actor] = await Promise.all([
      Comment.findById(_id),
      User.findById(userId).lean(),
    ]);

    if (!existing) {
      return res.status(404).json({ message: "Comment not found." });
    }

    const isAdmin = actor?.role === "admin";
    const isAuthor = String(existing.userid) === String(userId);
    if (!isAuthor && !isAdmin) {
      return res
        .status(403)
        .json({ message: "You can only delete your own comments." });
    }

    if (!isAdmin) {
      const elapsedMs =
        Date.now() - new Date(existing.commentedon || existing.createdAt).getTime();
      if (elapsedMs > EDIT_DELETE_LIMIT_MINUTES * 60 * 1000) {
        return res.status(403).json({
          message: `Comments can only be deleted within ${EDIT_DELETE_LIMIT_MINUTES} minutes of posting.`,
        });
      }
    }

    const activeRepliesCount = await Comment.countDocuments({
      parentCommentId: existing._id,
      isDeleted: false,
      moderationStatus: { $ne: "removed" },
    });

    const now = new Date();
    // Soft-delete preserves comment history & keeps reply threads intact when parent is deleted
    existing.isDeleted = true;
    existing.deletedAt = now;
    existing.deletedBy = userId;
    existing.replyCount = activeRepliesCount;
    await existing.save();

    if (existing.parentCommentId) {
      await Comment.updateOne(
        { _id: existing.parentCommentId, replyCount: { $gt: 0 } },
        { $inc: { replyCount: -1 } }
      );
    }

    await logModerationEvent({
      userId,
      username: actor?.name || existing.usercommented,
      videoid: existing.videoid,
      commentId: existing._id,
      action: "comment_deleted",
      reason:
        activeRepliesCount > 0
          ? "Parent comment soft-deleted while preserving existing replies"
          : "Comment deleted by author",
      contentSnippet: existing.commentbody,
    });

    return res.status(200).json({
      comment: true,
      preservedThread: activeRepliesCount > 0,
      data: serializeComment(existing, userId),
    });
  } catch (error) {
    console.error("Error deleting comment:", error);
    return res.status(500).json({ message: "Failed to delete comment." });
  }
};

export const reactToComment = async (req, res) => {
  const { id: _id } = req.params;
  const { type } = req.body;
  const userId = req.auth.userId;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found." });
  }
  if (!["like", "dislike"].includes(type)) {
    return res.status(400).json({ message: "Reaction must be 'like' or 'dislike'." });
  }

  try {
    const commentDoc = await Comment.findById(_id);
    if (!commentDoc || commentDoc.isDeleted || commentDoc.moderationStatus === "removed") {
      return res.status(404).json({ message: "Comment unavailable." });
    }

    const uidStr = String(userId);
    const hasLiked = commentDoc.likes.some((id) => String(id) === uidStr);
    const hasDisliked = commentDoc.dislikes.some((id) => String(id) === uidStr);

    if (type === "like") {
      if (hasLiked) {
        commentDoc.likes = commentDoc.likes.filter((id) => String(id) !== uidStr);
      } else {
        commentDoc.likes.push(userId);
        if (hasDisliked) {
          commentDoc.dislikes = commentDoc.dislikes.filter((id) => String(id) !== uidStr);
        }
      }
    } else {
      // Dislikes are recorded for ranking & review, never triggering automatic deletion
      if (hasDisliked) {
        commentDoc.dislikes = commentDoc.dislikes.filter((id) => String(id) !== uidStr);
      } else {
        commentDoc.dislikes.push(userId);
        if (hasLiked) {
          commentDoc.likes = commentDoc.likes.filter((id) => String(id) !== uidStr);
        }
      }
    }

    commentDoc.likeCount = commentDoc.likes.length;
    commentDoc.dislikeCount = commentDoc.dislikes.length;
    await commentDoc.save();

    return res.status(200).json({
      success: true,
      data: serializeComment(commentDoc, userId),
    });
  } catch (error) {
    console.error("Reaction error:", error);
    return res.status(500).json({ message: "Failed to update reaction." });
  }
};

export const translateComment = async (req, res) => {
  const { id: _id } = req.params;
  const { targetLang = "en", savePreference = false } = req.body;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found." });
  }

  try {
    const commentDoc = await Comment.findById(_id);
    if (!commentDoc || commentDoc.isDeleted || commentDoc.moderationStatus === "removed") {
      return res.status(404).json({ message: "Comment unavailable for translation." });
    }

    if (savePreference && req.auth?.userId) {
      User.updateOne(
        { _id: req.auth.userId },
        { $set: { preferredLanguage: targetLang } }
      ).catch(() => {});
    }

    const cached = commentDoc.translations?.get(targetLang);
    if (cached) {
      return res.status(200).json({
        success: true,
        translatedText: cached,
        sourceLanguage: commentDoc.originalLanguage || "auto",
        targetLanguage: targetLang,
        cached: true,
      });
    }

    const result = await translateText({
      text: commentDoc.commentbody,
      sourceLang: commentDoc.originalLanguage || "auto",
      targetLang,
    });

    commentDoc.translations.set(targetLang, result.translatedText);
    if (result.sourceLanguage && result.sourceLanguage !== "auto") {
      commentDoc.originalLanguage = result.sourceLanguage;
    }
    await commentDoc.save();

    return res.status(200).json({
      success: true,
      translatedText: result.translatedText,
      sourceLanguage: result.sourceLanguage,
      targetLanguage: targetLang,
      cached: false,
    });
  } catch (error) {
    if (error instanceof TranslationUnavailableError) {
      return res.status(503).json({
        success: false,
        translationFailed: true,
        message: error.message,
      });
    }
    console.error("Translation error:", error);
    return res.status(500).json({
      success: false,
      translationFailed: true,
      message: "Translation failed. Showing original comment.",
    });
  }
};

export const reportComment = async (req, res) => {
  const { id: _id } = req.params;
  const { reason, details = "" } = req.body;
  const reporterId = req.auth.userId;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found." });
  }

  const validReasons = [
    "spam",
    "harassment",
    "offensive",
    "misinformation",
    "malicious_link",
    "other",
  ];
  if (!validReasons.includes(reason)) {
    return res.status(400).json({ message: "Please select a valid report reason." });
  }

  try {
    const [commentDoc, reporter] = await Promise.all([
      Comment.findById(_id),
      User.findById(reporterId).lean(),
    ]);

    if (!commentDoc || commentDoc.isDeleted || commentDoc.moderationStatus === "removed") {
      return res.status(404).json({ message: "Comment unavailable." });
    }

    if (String(commentDoc.userid) === String(reporterId)) {
      return res.status(400).json({ message: "You cannot report your own comment." });
    }

    const existingReport = await CommentReport.findOne({
      commentId: commentDoc._id,
      reporterId,
    });
    if (existingReport) {
      return res.status(409).json({
        duplicateReport: true,
        message: "You have already reported this comment.",
      });
    }

    await CommentReport.create({
      commentId: commentDoc._id,
      videoid: commentDoc.videoid,
      reporterId,
      reporterName: reporter?.name || reporter?.email || "User",
      reason,
      details: String(details || "").trim().slice(0, 500),
      status: "pending",
    });

    commentDoc.isFlagged = true;
    if (commentDoc.moderationStatus !== "removed") {
      commentDoc.moderationStatus = "flagged";
    }
    commentDoc.reportCount = (commentDoc.reportCount || 0) + 1;
    await commentDoc.save();

    await logModerationEvent({
      userId: reporterId,
      username: reporter?.name || "User",
      videoid: commentDoc.videoid,
      commentId: commentDoc._id,
      action: "comment_reported",
      reason: `Reported for ${reason}${details ? `: ${details}` : ""}`,
      contentSnippet: commentDoc.commentbody,
      metadata: { reason, reportCount: commentDoc.reportCount },
    });

    return res.status(201).json({
      success: true,
      message: "Comment flagged for administrator review. Thank you for helping keep the community safe.",
      data: serializeComment(commentDoc, reporterId, new Set([String(commentDoc._id)])),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        duplicateReport: true,
        message: "You have already reported this comment.",
      });
    }
    console.error("Report comment error:", error);
    return res.status(500).json({ message: "Failed to submit report." });
  }
};

export const searchMentionUsers = async (req, res) => {
  const q = String(req.query.q || "").trim();
  try {
    const filter = q
      ? {
          $or: [
            { name: { $regex: q, $options: "i" } },
            { channelname: { $regex: q, $options: "i" } },
            { email: { $regex: q, $options: "i" } },
          ],
        }
      : {};

    const usersList = await User.find(filter)
      .select("name channelname email image")
      .limit(10)
      .lean();

    const formatted = usersList.map((u) => ({
      _id: String(u._id),
      name: u.name || u.channelname || u.email.split("@")[0],
      userHandle: createUserHandle(u.name || u.channelname, u.email),
      image: u.image || "",
    }));

    return res.status(200).json({ users: formatted });
  } catch (error) {
    console.error("Search mention users error:", error);
    return res.status(500).json({ message: "Failed to search users" });
  }
};

export const getModerationDashboard = async (req, res) => {
  const userId = req.auth.userId;
  const { videoId } = req.query;

  try {
    const actor = await User.findById(userId).lean();
    const isAdmin = actor?.role === "admin";

    // Determine which videos the user can moderate (all if admin, or videos uploaded by them)
    let scopedVideoIds = null;
    if (!isAdmin) {
      const myVideos = await Video.find({
        $or: [
          { uploader: String(userId) },
          ...(actor?.channelname ? [{ videochanel: actor.channelname }] : []),
        ],
      })
        .select("_id")
        .lean();
      scopedVideoIds = myVideos.map((v) => v._id);
    }

    const commentFilter = {
      $or: [{ isFlagged: true }, { moderationStatus: { $in: ["flagged", "removed"] } }],
    };
    if (videoId && mongoose.Types.ObjectId.isValid(videoId)) {
      commentFilter.videoid = videoId;
    } else if (scopedVideoIds !== null) {
      commentFilter.videoid = { $in: scopedVideoIds };
    }

    const flaggedComments = await Comment.find(commentFilter)
      .sort({ reportCount: -1, updatedAt: -1 })
      .limit(50)
      .lean();

    const flaggedIds = flaggedComments.map((c) => c._id);
    const reports = await CommentReport.find({
      commentId: { $in: flaggedIds },
    })
      .sort({ createdAt: -1 })
      .lean();

    const logFilter = {};
    if (videoId && mongoose.Types.ObjectId.isValid(videoId)) {
      logFilter.videoid = videoId;
    } else if (!isAdmin) {
      logFilter.$or = [
        { userId },
        ...(scopedVideoIds?.length ? [{ videoid: { $in: scopedVideoIds } }] : []),
      ];
    }

    const moderationLogs = await CommentModerationLog.find(logFilter)
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.status(200).json({
      isAdmin,
      flaggedComments: flaggedComments.map((c) => ({
        ...c,
        reports: reports.filter((r) => String(r.commentId) === String(c._id)),
      })),
      moderationLogs,
    });
  } catch (error) {
    console.error("Moderation dashboard error:", error);
    return res.status(500).json({ message: "Failed to load moderation records." });
  }
};

export const reviewFlaggedComment = async (req, res) => {
  const { id: _id } = req.params;
  const { decision, note = "" } = req.body;
  const reviewerId = req.auth.userId;

  if (!mongoose.Types.ObjectId.isValid(_id)) {
    return res.status(404).json({ message: "Comment not found." });
  }
  if (!["approve", "remove"].includes(decision)) {
    return res.status(400).json({ message: "Decision must be 'approve' or 'remove'." });
  }

  try {
    const [commentDoc, reviewer] = await Promise.all([
      Comment.findById(_id),
      User.findById(reviewerId).lean(),
    ]);

    if (!commentDoc) {
      return res.status(404).json({ message: "Comment not found." });
    }

    const videoDoc = await Video.findById(commentDoc.videoid).lean();
    const isAdmin = reviewer?.role === "admin";
    const isVideoOwner =
      videoDoc &&
      (String(videoDoc.uploader) === String(reviewerId) ||
        (reviewer?.channelname && videoDoc.videochanel === reviewer.channelname));

    if (!isAdmin && !isVideoOwner) {
      return res.status(403).json({
        message: "Only administrators or the video owner can moderate flagged comments.",
      });
    }

    const now = new Date();
    commentDoc.isFlagged = decision === "remove";
    commentDoc.moderationStatus = decision === "approve" ? "approved" : "removed";
    commentDoc.moderatedBy = reviewerId;
    commentDoc.moderatedAt = now;
    commentDoc.moderationNote = note || null;
    await commentDoc.save();

    await CommentReport.updateMany(
      { commentId: commentDoc._id, status: "pending" },
      {
        $set: {
          status: decision === "approve" ? "reviewed_kept" : "reviewed_removed",
          reviewedBy: reviewerId,
          reviewedAt: now,
          reviewNote: note || null,
        },
      }
    );

    await logModerationEvent({
      userId: reviewerId,
      username: reviewer?.name || "Moderator",
      videoid: commentDoc.videoid,
      commentId: commentDoc._id,
      action: decision === "approve" ? "admin_approved" : "admin_removed",
      reason:
        decision === "approve"
          ? `Approved after review${note ? `: ${note}` : ""}`
          : `Removed by moderator${note ? `: ${note}` : ""}`,
      contentSnippet: commentDoc.commentbody,
    });

    return res.status(200).json({
      success: true,
      data: serializeComment(commentDoc, reviewerId),
    });
  } catch (error) {
    console.error("Moderation review error:", error);
    return res.status(500).json({ message: "Failed to review comment." });
  }
};
