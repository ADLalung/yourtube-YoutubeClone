/**
 * Extracts public IP address and resolves city, state, country, and approximate location.
 * Uses reverse-proxy geo headers if available, then IP geolocation APIs with short timeouts
 * and caching, and gracefully falls back in offline/local environments.
 */

const geoCache = new Map();
const GEO_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export const normalizeIp = (rawIp = "") => {
  let ip = String(rawIp || "").trim();
  if (ip.includes(",")) {
    ip = ip.split(",")[0].trim();
  }
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  return ip;
};

export const isPrivateOrLocalIp = (ip = "") => {
  if (!ip) return true;
  if (ip === "127.0.0.1" || ip === "::1" || ip === "localhost" || ip === "0.0.0.0") {
    return true;
  }
  if (ip.startsWith("10.") || ip.startsWith("192.168.")) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) return true;
  return false;
};

export const extractClientIp = (req) => {
  const candidates = [
    req.headers["cf-connecting-ip"],
    req.headers["x-real-ip"],
    req.headers["x-forwarded-for"],
    req.headers["x-client-ip"],
    req.ip,
    req.socket?.remoteAddress,
  ];

  for (const candidate of candidates) {
    if (candidate) {
      const normalized = normalizeIp(candidate);
      if (normalized) return normalized;
    }
  }
  return "127.0.0.1";
};

const formatApproxLocation = ({ city, state, country, latitude, longitude }) => {
  const parts = [city, state, country].filter((v) => v && v !== "Unknown");
  const place = parts.length > 0 ? parts.join(", ") : "Unknown Location";
  if (typeof latitude === "number" && typeof longitude === "number") {
    const latDir = latitude >= 0 ? "N" : "S";
    const lonDir = longitude >= 0 ? "E" : "W";
    return `${place} (~${Math.abs(latitude).toFixed(2)}° ${latDir}, ${Math.abs(longitude).toFixed(2)}° ${lonDir})`;
  }
  return place;
};

const fetchJsonWithTimeout = async (url, timeoutMs = 2500) => {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
};

export const resolveLocationFromRequest = async (req) => {
  const rawIp = extractClientIp(req);

  // 1. Check proxy geo headers (Vercel / Cloudflare) when present
  const headerCity = req.headers["x-vercel-ip-city"] || req.headers["cf-ipcity"];
  const headerState = req.headers["x-vercel-ip-country-region"] || req.headers["cf-region"];
  const headerCountry = req.headers["x-vercel-ip-country"] || req.headers["cf-ipcountry"];
  const headerLat = req.headers["x-vercel-ip-latitude"] || req.headers["cf-iplatitude"];
  const headerLon = req.headers["x-vercel-ip-longitude"] || req.headers["cf-iplongitude"];

  if (headerCity && headerCountry && !isPrivateOrLocalIp(rawIp)) {
    const latitude = headerLat ? Number(headerLat) : null;
    const longitude = headerLon ? Number(headerLon) : null;
    const city = decodeURIComponent(String(headerCity));
    const state = headerState ? decodeURIComponent(String(headerState)) : "Unknown";
    const country = decodeURIComponent(String(headerCountry));
    return {
      ipAddress: rawIp,
      city,
      state,
      country,
      latitude: Number.isFinite(latitude) ? latitude : null,
      longitude: Number.isFinite(longitude) ? longitude : null,
      approximateLocation: formatApproxLocation({ city, state, country, latitude, longitude }),
    };
  }

  const isLocal = isPrivateOrLocalIp(rawIp);
  const cacheKey = isLocal ? "__local_public__" : rawIp;

  const cached = geoCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < GEO_CACHE_TTL_MS) {
    return {
      ...cached.value,
      ipAddress: isLocal ? cached.value.ipAddress : rawIp,
    };
  }

  // 2. Query ipwho.is (supports HTTPS, no API key, resolves caller's public IP when empty)
  try {
    const target = isLocal ? "" : encodeURIComponent(rawIp);
    const data = await fetchJsonWithTimeout(`https://ipwho.is/${target}`, 2500);
    if (data && data.success !== false) {
      const resolved = {
        ipAddress: isLocal && data.ip ? data.ip : rawIp,
        city: data.city || "Unknown",
        state: data.region || "Unknown",
        country: data.country || "Unknown",
        latitude: typeof data.latitude === "number" ? data.latitude : null,
        longitude: typeof data.longitude === "number" ? data.longitude : null,
      };
      resolved.approximateLocation = formatApproxLocation(resolved);

      if (geoCache.size > 500) geoCache.clear();
      geoCache.set(cacheKey, { cachedAt: Date.now(), value: resolved });
      return resolved;
    }
  } catch (err) {
    // Fallback below
  }

  // 3. Fallback to ip-api.com
  try {
    const target = isLocal ? "" : encodeURIComponent(rawIp);
    const data = await fetchJsonWithTimeout(
      `http://ip-api.com/json/${target}?fields=status,country,regionName,city,lat,lon,query`,
      2000
    );
    if (data && data.status === "success") {
      const resolved = {
        ipAddress: isLocal && data.query ? data.query : rawIp,
        city: data.city || "Unknown",
        state: data.regionName || "Unknown",
        country: data.country || "Unknown",
        latitude: typeof data.lat === "number" ? data.lat : null,
        longitude: typeof data.lon === "number" ? data.lon : null,
      };
      resolved.approximateLocation = formatApproxLocation(resolved);

      if (geoCache.size > 500) geoCache.clear();
      geoCache.set(cacheKey, { cachedAt: Date.now(), value: resolved });
      return resolved;
    }
  } catch (err) {
    // Offline fallback below
  }

  // 4. Graceful offline / private network fallback
  const fallback = {
    ipAddress: rawIp || "127.0.0.1",
    city: isLocal ? "Local Network" : "Unknown",
    state: isLocal ? "Local" : "Unknown",
    country: isLocal ? "Localhost" : "Unknown",
    latitude: null,
    longitude: null,
    approximateLocation: isLocal
      ? "Local Development Network (Offline/Private IP)"
      : "Approximate location unavailable",
  };
  return fallback;
};
