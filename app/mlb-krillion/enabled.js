export const mlbKrillionEnabled = process.env.NEXT_PUBLIC_MLB_KRILLION_ENABLED === "1" ||
  (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_MLB_KRILLION_ENABLED !== "0");
