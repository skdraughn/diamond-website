export const HIGHER_LOWER_STAT_FIELDS = ["ERA", "K", "AVG", "HR", "RBI", "SB"];

export const validateHigherLowerDataset = (dataset) => {
  const metadata = dataset?.metadata;
  if (dataset?.schemaVersion !== 1 || !Number.isInteger(metadata?.season) || metadata.season < 1876 ||
      metadata.seasonType !== "regular" || !metadata.datasetVersion ||
      JSON.stringify(metadata.statFields) !== JSON.stringify(HIGHER_LOWER_STAT_FIELDS)) {
    throw new Error("Higher Lower dataset metadata is invalid.");
  }
  const ids = new Set();
  if (!Array.isArray(dataset.players) || dataset.players.length < 2) throw new Error("Higher Lower player pool is empty.");
  for (const player of dataset.players) {
    if (!player?.id || !player.n || !player.tID || !player.p || ids.has(String(player.id)) || !Array.isArray(player.st) || player.st.length !== 6 ||
        player.st.some((value) => value !== null && (!Number.isFinite(value) || value < 0))) {
      throw new Error("Higher Lower dataset contains an invalid player.");
    }
    ids.add(String(player.id));
  }
  for (const mode of getHigherLowerModeDefinitions(metadata)) {
    const candidates = dataset.players.filter(player => player.st[mode.statIndex] !== null &&
      (mode.isInverse ? player.st[mode.statIndex] > 0 : player.st[mode.statIndex] >= mode.threshold));
    if (candidates.length < 2) throw new Error("Higher Lower dataset has an empty category.");
  }
  return dataset;
};

export const getHigherLowerModeDefinitions = (metadata) => {
  const season = metadata?.season;
  if (metadata && !Number.isInteger(season)) throw new Error("Higher Lower season is missing.");
  return [
    ["ERA", "Pick the pitcher with the lower ERA", Infinity, true],
    ["Strikeouts", "Pick the player with more strikeouts", 1, false],
    ["Batting Average", "Pick the player with the higher batting average", 0.01, false],
    ["Home Runs", "Pick the player with more home runs", 5, false],
    ["RBIs", "Pick the player with more RBIs", 5, false],
    ["Stolen Bases", "Pick the player with more stolen bases", 5, false],
  ].map(([label, prompt, threshold, isInverse], statIndex) => ({
    title: season ? `${season} ${label}` : label, subtitle: season ? `${prompt} in ${season}` : prompt,
    season, statIndex, threshold, isInverse,
  }));
};


export const HIGHER_LOWER_FILE_FLAG_KEY = "higherlowerfilename";
export const HIGHER_LOWER_DEFAULT_FILE = "higher-lower-2026-dfc68263bd96.json";
export const HIGHER_LOWER_BASE_URL = "https://diamondtrivia-public-bucket.s3.us-east-1.amazonaws.com/data";
export const sanitizeHigherLowerFileName = (value) =>
  typeof value === "string" && /^higher-lower-[A-Za-z0-9_-]+\.json$/.test(value)
    ? value : HIGHER_LOWER_DEFAULT_FILE;

// S3 serves gzipped bytes at the .json key with Content-Encoding: gzip.
// Native/browser fetch decompresses the response before text()/json().
export const fetchHigherLowerDataset = async (fileName, { fetchImpl = fetch, sha256 } = {}) => {
  const safeName = sanitizeHigherLowerFileName(fileName);
  if (safeName !== fileName) throw new Error("Invalid Higher Lower filename.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetchImpl(`${HIGHER_LOWER_BASE_URL}/${safeName}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Higher Lower download failed: ${response.status}`);
    const raw = await response.text();
    if (raw.length > 256 * 1024) throw new Error("Higher Lower dataset exceeds the size limit.");
    const expected = safeName.match(/-([a-f0-9]{12})\.json$/)?.[1];
    if (!expected || typeof sha256 !== "function" || !(await sha256(raw)).startsWith(expected)) {
      throw new Error("Higher Lower dataset checksum failed.");
    }
    return validateHigherLowerDataset(JSON.parse(raw));
  } finally {
    clearTimeout(timeout);
  }
};
