export const legacyRoundMs = 20_000;
export const roundMs = 25_000;

// Every player gets the same clock for a given Eastern board date.
export function boardRoundMs(day) {
  return day >= "2026-11-27" ? roundMs : legacyRoundMs;
}
