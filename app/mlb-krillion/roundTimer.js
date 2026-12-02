export const legacyRoundMs = 20_000;
export const roundMs = 25_000;

// The leaderboard is shared by everyone playing the same Eastern daily board.
export function boardRoundMs(day) {
  return day >= "2026-11-27" ? roundMs : legacyRoundMs;
}
