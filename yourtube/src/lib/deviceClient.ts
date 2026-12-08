/**
 * Client-side device ID, User-Agent Client Hints, and IST adaptive theme helpers.
 */

export const DEVICE_ID_STORAGE_KEY = "yt_device_id";
export const SESSION_TOKEN_KEY = "yourtube_session_token";
export const SESSION_ID_KEY = "yourtube_session_id";

export const getOrCreateDeviceId = (): string => {
  if (typeof window === "undefined") return "ssr-client";
  try {
    let devId = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (!devId) {
      const rand =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Math.random().toString(36).slice(2, 12)}_${Date.now()}`;
      devId = `dev_${rand}`;
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, devId);
    }
    return devId;
  } catch {
    return "browser-client";
  }
};

export interface ClientHintsPayload {
  model?: string;
  platform?: string;
  platformVersion?: string;
  mobile?: boolean;
  brands?: Array<{ brand: string; version: string }>;
}

export const collectClientHints = async (): Promise<ClientHintsPayload> => {
  if (typeof navigator === "undefined") return {};
  const uaData = (navigator as any).userAgentData;
  if (!uaData) return {};

  const hints: ClientHintsPayload = {
    mobile: Boolean(uaData.mobile),
    platform: uaData.platform,
    brands: Array.isArray(uaData.brands) ? uaData.brands : undefined,
  };

  if (typeof uaData.getHighEntropyValues === "function") {
    try {
      const highEntropy = await uaData.getHighEntropyValues([
        "model",
        "platform",
        "platformVersion",
        "fullVersionList",
      ]);
      if (highEntropy.model) hints.model = highEntropy.model;
      if (highEntropy.platform) hints.platform = highEntropy.platform;
      if (highEntropy.platformVersion)
        hints.platformVersion = highEntropy.platformVersion;
      if (Array.isArray(highEntropy.fullVersionList)) {
        hints.brands = highEntropy.fullVersionList;
      }
    } catch {
      // Permission or browser restriction; fallback to basic hints
    }
  }

  return hints;
};

/**
 * Computes IST (Asia/Kolkata) hour and returns "light" between 5:00 AM and 12:00 PM IST,
 * otherwise "dark".
 */
export const getAdaptiveThemeForIST = (date: Date = new Date()): "light" | "dark" => {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      hour12: false,
    });
    let hour = Number(formatter.format(date));
    if (hour === 24) hour = 0;
    return hour >= 5 && hour < 12 ? "light" : "dark";
  } catch {
    return "dark";
  }
};

export const formatISTTime = (date: Date = new Date()): string => {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(date);
  } catch {
    return "";
  }
};
