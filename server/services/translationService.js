/**
 * Multilingual translation service with caching, primary/fallback providers,
 * and graceful error reporting on network/provider failure.
 */

export const SUPPORTED_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "hi", name: "Hindi" },
  { code: "es", name: "Spanish" },
  { code: "fr", name: "French" },
  { code: "de", name: "German" },
  { code: "ja", name: "Japanese" },
  { code: "ko", name: "Korean" },
  { code: "zh-CN", name: "Chinese (Simplified)" },
  { code: "ar", name: "Arabic" },
  { code: "pt", name: "Portuguese" },
  { code: "ru", name: "Russian" },
  { code: "ta", name: "Tamil" },
  { code: "te", name: "Telugu" },
  { code: "bn", name: "Bengali" },
  { code: "mr", name: "Marathi" },
  { code: "it", name: "Italian" },
];

const translationCache = new Map();

export class TranslationUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = "TranslationUnavailableError";
  }
}

export const translateText = async ({
  text,
  sourceLang = "auto",
  targetLang = "en",
}) => {
  const input = String(text || "").trim();
  if (!input) {
    return {
      translatedText: "",
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
    };
  }

  if (sourceLang !== "auto" && sourceLang === targetLang) {
    return {
      translatedText: input,
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
    };
  }

  const cacheKey = `${sourceLang}::${targetLang}::${input}`;
  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey);
  }

  // 1. Primary provider: Google Translate public endpoint
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${encodeURIComponent(
      sourceLang || "auto"
    )}&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(input)}`;

    const resp = await fetch(url, {
      signal: AbortSignal.timeout(3500),
      headers: { Accept: "application/json" },
    });

    if (resp.ok) {
      const data = await resp.json();
      if (Array.isArray(data) && Array.isArray(data[0])) {
        const translatedText = data[0]
          .map((seg) => (Array.isArray(seg) ? seg[0] : ""))
          .join("")
          .trim();
        const detectedSource = typeof data[2] === "string" ? data[2] : sourceLang;
        if (translatedText) {
          const result = {
            translatedText,
            sourceLanguage: detectedSource,
            targetLanguage: targetLang,
            provider: "google-gtx",
          };
          if (translationCache.size > 1000) translationCache.clear();
          translationCache.set(cacheKey, result);
          return result;
        }
      }
    }
  } catch {
    // Fallback below
  }

  // 2. Secondary provider: MyMemory API (requires explicit source language, fallback 'en' if 'auto')
  try {
    const srcForMyMemory = sourceLang === "auto" ? "en" : sourceLang;
    if (srcForMyMemory !== targetLang) {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
        input
      )}&langpair=${encodeURIComponent(srcForMyMemory)}|${encodeURIComponent(
        targetLang
      )}`;

      const resp = await fetch(url, {
        signal: AbortSignal.timeout(3500),
        headers: { Accept: "application/json" },
      });

      if (resp.ok) {
        const data = await resp.json();
        const translatedText = data?.responseData?.translatedText;
        if (
          translatedText &&
          data?.responseStatus === 200 &&
          !String(translatedText).toUpperCase().includes("INVALID LANGUAGE PAIR")
        ) {
          const result = {
            translatedText: String(translatedText).trim(),
            sourceLanguage: srcForMyMemory,
            targetLanguage: targetLang,
            provider: "mymemory",
          };
          if (translationCache.size > 1000) translationCache.clear();
          translationCache.set(cacheKey, result);
          return result;
        }
      }
    }
  } catch {
    // Throw structured unavailable error below
  }

  throw new TranslationUnavailableError(
    "Translation service is temporarily unavailable. Please try again later."
  );
};
