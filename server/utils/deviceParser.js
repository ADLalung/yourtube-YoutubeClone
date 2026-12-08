/**
 * Parses User-Agent string and optional Client Hints into structured browser, OS,
 * device type (Desktop, Mobile, Tablet), and device model metadata.
 */

export const parseUserAgent = (uaString = "", clientHints = {}) => {
  const ua = String(uaString || "");

  // 1. Browser name & version
  let browserName = "Unknown";
  let browserVersion = "";

  const browserMatchers = [
    { name: "Edge", regex: /(?:Edg|EdgA|EdgiOS)\/([\d.]+)/ },
    { name: "Opera", regex: /(?:OPR|Opera)\/([\d.]+)/ },
    { name: "Samsung Internet", regex: /SamsungBrowser\/([\d.]+)/ },
    { name: "Vivaldi", regex: /Vivaldi\/([\d.]+)/ },
    { name: "Brave", regex: /Brave\/([\d.]+)/ },
    { name: "UC Browser", regex: /UCBrowser\/([\d.]+)/ },
    { name: "Firefox", regex: /(?:Firefox|FxiOS)\/([\d.]+)/ },
    { name: "Chrome", regex: /(?:Chrome|CriOS)\/([\d.]+)/ },
    { name: "Safari", regex: /Version\/([\d.]+).*Safari\// },
    { name: "Internet Explorer", regex: /(?:MSIE |rv:)([\d.]+)/ },
  ];

  // Check Client Hints fullVersionList first for Chromium brands like Brave/Edge/Chrome
  if (Array.isArray(clientHints?.brands) && clientHints.brands.length > 0) {
    const preferredBrands = ["Brave", "Microsoft Edge", "Opera", "Google Chrome", "Chromium"];
    for (const target of preferredBrands) {
      const hit = clientHints.brands.find(
        (b) => b?.brand && b.brand.toLowerCase().includes(target.toLowerCase())
      );
      if (hit) {
        browserName =
          target === "Microsoft Edge"
            ? "Edge"
            : target === "Google Chrome"
            ? "Chrome"
            : target;
        browserVersion = hit.version || "";
        break;
      }
    }
  }

  if (browserName === "Unknown" || !browserVersion) {
    for (const matcher of browserMatchers) {
      const match = ua.match(matcher.regex);
      if (match) {
        if (browserName === "Unknown") browserName = matcher.name;
        if (!browserVersion) browserVersion = match[1] || "";
        break;
      }
    }
  }

  // 2. Operating System & version
  let os = "Unknown";
  let osVersion = "";

  if (/Windows NT ([\d.]+)/i.test(ua)) {
    os = "Windows";
    const ntVer = ua.match(/Windows NT ([\d.]+)/i)?.[1];
    const ntMap = {
      "10.0": "10/11",
      "6.3": "8.1",
      "6.2": "8",
      "6.1": "7",
    };
    osVersion = ntMap[ntVer] || ntVer || "";
    if (clientHints?.platform === "Windows" && clientHints?.platformVersion) {
      const major = parseInt(String(clientHints.platformVersion).split(".")[0], 10);
      if (!Number.isNaN(major)) {
        osVersion = major >= 13 ? "11" : "10";
      }
    }
  } else if (/iPad|iPhone|iPod/i.test(ua)) {
    os = /iPad/i.test(ua) ? "iPadOS" : "iOS";
    const iosMatch = ua.match(/OS ([\d_]+)/i);
    osVersion = iosMatch ? iosMatch[1].replace(/_/g, ".") : "";
  } else if (/Android ([\d.]+)/i.test(ua)) {
    os = "Android";
    osVersion = ua.match(/Android ([\d.]+)/i)?.[1] || "";
  } else if (/Mac OS X ([\d_]+)/i.test(ua)) {
    os = "macOS";
    const macMatch = ua.match(/Mac OS X ([\d_]+)/i);
    osVersion = macMatch ? macMatch[1].replace(/_/g, ".") : "";
  } else if (/CrOS/i.test(ua)) {
    os = "ChromeOS";
  } else if (/Ubuntu/i.test(ua)) {
    os = "Ubuntu Linux";
  } else if (/Linux/i.test(ua)) {
    os = "Linux";
  }

  // 3. Device Type (Desktop, Mobile, or Tablet)
  let deviceType = "Desktop";
  if (
    /iPad|Tablet|PlayBook|Silk/i.test(ua) ||
    (/Android/i.test(ua) && !/Mobile/i.test(ua))
  ) {
    deviceType = "Tablet";
  } else if (
    /Mobi|iPhone|iPod|Android.*Mobile|Windows Phone|BlackBerry|Opera Mini|IEMobile/i.test(ua) ||
    clientHints?.mobile === true
  ) {
    deviceType = "Mobile";
  } else if (!ua && !clientHints?.platform) {
    deviceType = "Unknown";
  }

  // 4. Device Model (where available)
  let deviceModel = "Unavailable";
  if (clientHints?.model && String(clientHints.model).trim()) {
    deviceModel = String(clientHints.model).trim();
  } else if (/iPhone/i.test(ua)) {
    deviceModel = "Apple iPhone";
  } else if (/iPad/i.test(ua)) {
    deviceModel = "Apple iPad";
  } else if (/iPod/i.test(ua)) {
    deviceModel = "Apple iPod";
  } else if (/Macintosh/i.test(ua)) {
    deviceModel = "Apple Mac";
  } else if (/Android/i.test(ua)) {
    // Extract model token inside parentheses after Android version, e.g. "(Linux; Android 13; SM-S918B Build/...)"
    const androidParen = ua.match(/\(([^)]+)\)/);
    if (androidParen) {
      const segments = androidParen[1].split(";").map((s) => s.trim());
      const candidate = segments.find(
        (seg) =>
          seg &&
          !/^Linux$/i.test(seg) &&
          !/^U$/i.test(seg) &&
          !/^Android/i.test(seg) &&
          !/^K$/i.test(seg) &&
          !/^[a-z]{2}(-[A-Za-z]{2})?$/i.test(seg) &&
          !/^wv$/i.test(seg)
      );
      if (candidate) {
        const cleaned = candidate.replace(/\s+Build\/.*$/i, "").trim();
        if (cleaned) deviceModel = cleaned;
      }
    }
  } else if (/CrOS/i.test(ua)) {
    deviceModel = "Chromebook";
  }

  return {
    browserName,
    browserVersion,
    os,
    osVersion,
    deviceType,
    deviceModel,
    userAgent: ua,
  };
};
