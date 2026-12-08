/**
 * Utilities for IST (Asia/Kolkata, UTC+05:30) adaptive theme resolution.
 * Between 5:00 AM and 12:00 PM IST (05:00:00 - 11:59:59) -> "light"
 * All other hours (12:00:00 - 04:59:59) -> "dark"
 */

export const getISTDateParts = (date = new Date()) => {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map = {};
  for (const part of parts) {
    if (part.type !== "literal") {
      map[part.type] = part.value;
    }
  }

  let hour = Number(map.hour);
  if (hour === 24) hour = 0;

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour,
    minute: Number(map.minute),
    second: Number(map.second),
    formatted: `${map.year}-${map.month}-${map.day} ${String(hour).padStart(2, "0")}:${map.minute}:${map.second} IST`,
  };
};

export const getAdaptiveThemeForIST = (date = new Date()) => {
  const { hour } = getISTDateParts(date);
  // Light theme between 5:00 AM (hour >= 5) and 12:00 PM (hour < 12) IST
  return hour >= 5 && hour < 12 ? "light" : "dark";
};
