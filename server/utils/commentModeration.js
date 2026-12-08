import crypto from "crypto";

const getCaptchaSecret = () =>
  process.env.CAPTCHA_SECRET ||
  process.env.JWT_SECRET ||
  "yourtube-comment-captcha-secret";

// Single-use nonce tracker & sliding-window rate limiter
const usedCaptchaNonces = new Map(); // nonce -> expiresAt
const userPostTimestamps = new Map(); // userId -> number[]

const CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
setInterval(() => {
  const now = Date.now();
  for (const [nonce, exp] of usedCaptchaNonces.entries()) {
    if (exp < now) usedCaptchaNonces.delete(nonce);
  }
  for (const [uid, times] of userPostTimestamps.entries()) {
    const recent = times.filter((t) => now - t < 10 * 60 * 1000);
    if (recent.length === 0) userPostTimestamps.delete(uid);
    else userPostTimestamps.set(uid, recent);
  }
}, CLEANUP_INTERVAL_MS).unref?.();

// Profanity & abusive word stems (checked on word boundaries and normalized leetspeak)
const PROFANITY_WORDS = [
  "fuck",
  "fucking",
  "fucker",
  "motherfucker",
  "shit",
  "bullshit",
  "bitch",
  "bitches",
  "asshole",
  "bastard",
  "dickhead",
  "cunt",
  "whore",
  "slut",
  "retard",
  "retarded",
  "faggot",
  "nigger",
  "nigga",
  "chutiya",
  "madarchod",
  "behenchod",
  "bhenchod",
  "bhosdike",
  "harami",
  "kamina",
  "randi",
  "gandu",
  "lund",
  "chodu",
];

const deobfuscateForProfanity = (text = "") => {
  return String(text)
    .toLowerCase()
    .replace(/[@4]/g, "a")
    .replace(/[1!|]/g, "i")
    .replace(/[3]/g, "e")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[7]/g, "t")
    .replace(/(.)\1{2,}/g, "$1$1");
};

export const checkProfanity = (text = "") => {
  const rawLower = String(text).toLowerCase();
  const normalized = deobfuscateForProfanity(text);
  // Also check stripped separators between letters like "f.u.c.k" or "f u c k"
  const compactTokens = rawLower
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter(Boolean);

  for (const word of PROFANITY_WORDS) {
    const boundaryRegex = new RegExp(`\\b${word}\\b`, "i");
    if (boundaryRegex.test(rawLower) || boundaryRegex.test(normalized)) {
      return {
        blocked: true,
        matchedTerm: word,
        reason: "Your comment contains abusive or inappropriate language.",
      };
    }
    // Catch masked characters like "f*ck", "f**k", "sh!t", "b*tch"
    if (word.length >= 4) {
      const innerPattern = word
        .slice(1, -1)
        .split("")
        .map((ch) => `[${ch}\\*\\-_\\.#@$!]{1,2}`)
        .join("");
      const maskedPattern = new RegExp(
        `\\b${word[0]}(?:${innerPattern}|[\\*\\-_\\.#@$!]{1,3})${word.slice(-1)}\\b`,
        "i"
      );
      if (maskedPattern.test(rawLower)) {
        return {
          blocked: true,
          matchedTerm: word,
          reason: "Your comment contains masked profanity or abusive language.",
        };
      }
    }
  }

  // Catch single-letter spaced profanity like "f u c k"
  const collapsedShortRuns = rawLower.replace(/\b([a-z])\s+(?=[a-z]\b)/g, "$1");
  for (const word of PROFANITY_WORDS) {
    if (new RegExp(`\\b${word}\\b`, "i").test(collapsedShortRuns)) {
      return {
        blocked: true,
        matchedTerm: word,
        reason: "Your comment contains obfuscated abusive language.",
      };
    }
  }

  void compactTokens;
  return { blocked: false };
};

const SUSPICIOUS_URL_PATTERNS = [
  /javascript:/i,
  /data:/i,
  /vbscript:/i,
  /https?:\/\/(?:\d{1,3}\.){3}\d{1,3}/i, // IP-literal URLs
  /hxxps?:\/\//i,
  /\[(?:dot|\.)\]/i,
  /\.(?:exe|bat|cmd|scr|apk|msi|ps1|vbs|dll)(?:[?#\s]|$)/i,
  /(?:bit\.ly|tinyurl\.com|goo\.gl|t\.co|rb\.gy|cutt\.ly|grabify|iplogger|ngrok\.io|ngrok-free\.app|\.onion)/i,
];

export const checkMaliciousLinks = (text = "") => {
  const input = String(text || "");

  for (const pattern of SUSPICIOUS_URL_PATTERNS) {
    if (pattern.test(input)) {
      return {
        blocked: true,
        reason:
          "Suspicious, shortened, or potentially malicious links are not allowed in comments.",
      };
    }
  }

  // Block excessive URLs / external spam links (e.g. >= 2 URLs or any suspicious promotional link)
  const urls = input.match(/(?:https?:\/\/|www\.)[^\s]+/gi) || [];
  if (urls.length > 0) {
    return {
      blocked: true,
      reason:
        "External links are blocked to prevent phishing, malware, and spam.",
    };
  }

  return { blocked: false };
};

export const checkSpecialCharsOrEmojiSpam = (text = "") => {
  const trimmed = String(text || "").trim();
  if (!trimmed) {
    return { blocked: true, reason: "Comment cannot be empty." };
  }
  if (trimmed.length > 2000) {
    return {
      blocked: true,
      reason: "Comment exceeds the 2,000-character limit.",
    };
  }

  // 1. Repeated consecutive special symbols (e.g. "!!!!!", "?????", "$$$$$")
  if (/([^\w\s\p{L}\p{N}])\1{4,}/u.test(trimmed)) {
    return {
      blocked: true,
      reason:
        "Repeated special characters are not allowed. Please write a meaningful comment.",
    };
  }

  // 2. Repeated single character elongation (e.g. "aaaaaaaa", "11111111")
  if (/(.)\1{6,}/u.test(trimmed)) {
    return {
      blocked: true,
      reason: "Excessive repeated characters detected.",
    };
  }

  // 3. Emoji spam detection
  const emojiMatches =
    trimmed.match(/[\p{Emoji_Presentation}\p{Extended_Pictographic}]/gu) || [];
  const withoutSpaces = trimmed.replace(/\s+/g, "");
  const nonEmojiText = withoutSpaces
    .replace(/[\p{Emoji_Presentation}\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .trim();

  if (emojiMatches.length >= 6) {
    return {
      blocked: true,
      reason: "Excessive emojis detected. Please limit repeated emojis.",
    };
  }
  if (emojiMatches.length >= 4 && nonEmojiText.length === 0) {
    return {
      blocked: true,
      reason: "Emoji-only spam comments are not permitted.",
    };
  }

  // 4. Predominantly special characters / punctuation
  const lettersAndDigits =
    trimmed.match(/[\p{L}\p{N}]/gu) || [];
  const nonSpaceChars = withoutSpaces.length;
  if (
    nonSpaceChars >= 5 &&
    lettersAndDigits.length / nonSpaceChars < 0.35
  ) {
    return {
      blocked: true,
      reason:
        "Comments consisting mostly of special characters or symbols are blocked.",
    };
  }

  return { blocked: false };
};

export const normalizeCommentText = (text = "") => {
  return String(text || "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[!?.]+$/g, "")
    .trim();
};

export const extractMentions = (text = "") => {
  const matches = String(text || "").match(/@([a-zA-Z0-9_.-]{2,32})/g) || [];
  const handles = matches.map((m) => m.slice(1).toLowerCase());
  return Array.from(new Set(handles));
};

export const createUserHandle = (name = "", email = "") => {
  const base = (name || email.split("@")[0] || "user")
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return base || "user";
};

export const detectLanguageFromText = (text = "") => {
  const sample = String(text || "").trim();
  if (!sample) return { code: "en", name: "English" };

  const scriptDetectors = [
    { regex: /[\u0900-\u097F]/, code: "hi", name: "Hindi" },
    { regex: /[\u0B80-\u0BFF]/, code: "ta", name: "Tamil" },
    { regex: /[\u0C00-\u0C7F]/, code: "te", name: "Telugu" },
    { regex: /[\u0980-\u09FF]/, code: "bn", name: "Bengali" },
    { regex: /[\u0A80-\u0AFF]/, code: "gu", name: "Gujarati" },
    { regex: /[\u0C80-\u0CFF]/, code: "kn", name: "Kannada" },
    { regex: /[\u0D00-\u0D7F]/, code: "ml", name: "Malayalam" },
    { regex: /[\u0A00-\u0A7F]/, code: "pa", name: "Punjabi" },
    { regex: /[\u0600-\u06FF]/, code: "ar", name: "Arabic" },
    { regex: /[\u0400-\u04FF]/, code: "ru", name: "Russian" },
    { regex: /[\uAC00-\uD7AF\u1100-\u11FF]/, code: "ko", name: "Korean" },
    { regex: /[\u3040-\u309F\u30A0-\u30FF]/, code: "ja", name: "Japanese" },
    { regex: /[\u4E00-\u9FFF]/, code: "zh-CN", name: "Chinese" },
  ];

  for (const det of scriptDetectors) {
    if (det.regex.test(sample)) {
      return { code: det.code, name: det.name };
    }
  }

  const lower = sample.toLowerCase();
  if (/[ñ¿¡]|\b(hola|gracias|muy|bueno|video|excelente|encanta|por favor)\b/i.test(lower)) {
    return { code: "es", name: "Spanish" };
  }
  if (/[çœ]|\b(bonjour|merci|très|vidéo|génial|j'adore|avec)\b/i.test(lower)) {
    return { code: "fr", name: "French" };
  }
  if (/[äöüß]|\b(danke|sehr|gute|schön|ich|das ist|super)\b/i.test(lower)) {
    return { code: "de", name: "German" };
  }
  if (/[ãõ]|\b(obrigado|obrigada|muito|bom|vídeo|adorei)\b/i.test(lower)) {
    return { code: "pt", name: "Portuguese" };
  }

  return { code: "en", name: "English" };
};

export const generateCaptchaChallenge = (userId) => {
  const a = crypto.randomInt(2, 25);
  const b = crypto.randomInt(1, 20);
  const useSub = a > b && crypto.randomInt(0, 2) === 1;
  const answer = useSub ? a - b : a + b;
  const questionText = useSub ? `${a} - ${b} = ?` : `${a} + ${b} = ?`;
  const nonce = crypto.randomBytes(12).toString("hex");
  const expiresAt = Date.now() + 5 * 60 * 1000;

  const payload = Buffer.from(
    JSON.stringify({
      userId: String(userId),
      answer: String(answer),
      nonce,
      expiresAt,
    })
  ).toString("base64url");

  const sig = crypto
    .createHmac("sha256", getCaptchaSecret())
    .update(payload)
    .digest("base64url");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="48" viewBox="0 0 180 48">
    <rect width="180" height="48" rx="8" fill="#18181b"/>
    <line x1="8" y1="${crypto.randomInt(10, 38)}" x2="172" y2="${crypto.randomInt(10, 38)}" stroke="#52525b" stroke-width="1.5"/>
    <line x1="15" y1="${crypto.randomInt(8, 40)}" x2="165" y2="${crypto.randomInt(8, 40)}" stroke="#dc2626" stroke-width="1" stroke-dasharray="4 3"/>
    <text x="90" y="31" text-anchor="middle" font-family="monospace" font-size="22" font-weight="bold" fill="#f4f4f5" letter-spacing="2">${questionText}</text>
  </svg>`;

  return {
    captchaToken: `${payload}.${sig}`,
    question: `Solve to verify you are human: ${questionText}`,
    svgDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    expiresAt,
  };
};

export const verifyCaptchaToken = ({ captchaToken, captchaAnswer, userId }) => {
  if (!captchaToken || captchaAnswer === undefined || captchaAnswer === null) {
    return { valid: false, reason: "CAPTCHA solution is required." };
  }

  const parts = String(captchaToken).split(".");
  if (parts.length !== 2) {
    return { valid: false, reason: "Invalid CAPTCHA token." };
  }

  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getCaptchaSecret())
    .update(payload)
    .digest("base64url");

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: "CAPTCHA signature invalid." };
  }

  let parsed;
  try {
    parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return { valid: false, reason: "Malformed CAPTCHA payload." };
  }

  if (String(parsed.userId) !== String(userId)) {
    return { valid: false, reason: "CAPTCHA belongs to another user." };
  }

  if (Date.now() > Number(parsed.expiresAt)) {
    return { valid: false, reason: "CAPTCHA expired. Please refresh and try again." };
  }

  if (usedCaptchaNonces.has(parsed.nonce)) {
    return { valid: false, reason: "CAPTCHA already used. Please solve a new one." };
  }

  if (String(captchaAnswer).trim() !== String(parsed.answer).trim()) {
    return { valid: false, reason: "Incorrect CAPTCHA answer." };
  }

  usedCaptchaNonces.set(parsed.nonce, Number(parsed.expiresAt));
  return { valid: true };
};

export const checkRateLimitAndCaptcha = ({
  userId,
  recentDbCount = 0,
  captchaToken,
  captchaAnswer,
}) => {
  const now = Date.now();
  const key = String(userId);
  const history = (userPostTimestamps.get(key) || []).filter(
    (t) => now - t < 5 * 60 * 1000
  );

  // 1. Burst cooldown (minimum 3 seconds between comments)
  const lastPost = history[history.length - 1];
  if (lastPost && now - lastPost < 3000) {
    return {
      allowed: false,
      status: 429,
      action: "blocked_rate_limit",
      reason: "You are commenting too quickly. Please wait a few seconds.",
    };
  }

  // 2. Hard flood protection (> 12 comments in 5 minutes)
  if (history.length >= 12) {
    return {
      allowed: false,
      status: 429,
      action: "blocked_rate_limit",
      reason:
        "Comment flooding detected. Please wait a couple of minutes before posting again.",
    };
  }

  // 3. Require CAPTCHA after repeated posting attempts (>= 3 in last 2 minutes)
  const recent2Min = history.filter((t) => now - t < 2 * 60 * 1000).length;
  const effectiveRecent = Math.max(recent2Min, recentDbCount);
  if (effectiveRecent >= 3) {
    if (!captchaToken || captchaAnswer === undefined || captchaAnswer === "") {
      return {
        allowed: false,
        status: 429,
        requiresCaptcha: true,
        action: "captcha_required",
        reason:
          "Multiple rapid comment attempts detected. Please complete the CAPTCHA to continue.",
        captcha: generateCaptchaChallenge(userId),
      };
    }

    const verified = verifyCaptchaToken({ captchaToken, captchaAnswer, userId });
    if (!verified.valid) {
      return {
        allowed: false,
        status: 400,
        requiresCaptcha: true,
        action: "captcha_failed",
        reason: verified.reason,
        captcha: generateCaptchaChallenge(userId),
      };
    }
  }

  history.push(now);
  userPostTimestamps.set(key, history);
  return { allowed: true };
};
