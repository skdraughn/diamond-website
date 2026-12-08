import { decodeDiamondCombination, validateOneSixtyTwoZeroCatalog } from "./gameLogic.js";

const LOCAL_FALLBACK = "/data/one-sixty-two-zero.local.json";
const CATALOG_ROOT = "https://diamondtrivia-public-bucket.s3.amazonaws.com/data/one-sixty-two-zero/v2/";
// Drafts saved before catalog URLs were persisted can still reference the catalog active at rollout.
const previousCatalogs = {
  "mlb-2025-a16151c7a3ed": `${CATALOG_ROOT}catalog-mlb-2025-a16151c7a3ed-70d55ca7a160.json`,
};

async function fetchCatalog(url) {
  const response = await fetch(url, { cache: "no-store" });
  if (!response.ok) throw new Error(`162-0 catalog request failed (${response.status}).`);
  const catalog = validateOneSixtyTwoZeroCatalog(await response.json());
  const combinations = catalog.combinations.map((combination) => {
    const decoded = decodeDiamondCombination(combination);
    return { ...decoded, decadeEnd: decoded.decade };
  });
  return {
    ...catalog,
    catalogURL: url,
    catalogChecksum: catalog.catalogChecksum || catalog.catalogVersion,
    calibration: {},
    combinations,
  };
}

export async function loadAttemptCatalog(attempt, current) {
  if (!attempt) return current;
  const matches = (catalog) => attempt.catalogVersion === catalog.catalogVersion
    && attempt.catalogChecksum === catalog.catalogChecksum;
  let original = current;
  if (!matches(current)) {
    const stored = attempt.catalogURL;
    const safeStoredURL = typeof stored === "string" && stored.startsWith(CATALOG_ROOT)
      && /^catalog-[a-z0-9-]+\.json$/.test(stored.slice(CATALOG_ROOT.length));
    const url = safeStoredURL ? stored : previousCatalogs[attempt.catalogVersion] || LOCAL_FALLBACK;
    original = await fetchCatalog(url);
  }
  if (!matches(original) || !Array.isArray(attempt.spins) || !attempt.spins.every((spin) =>
    original.combinations.some((combination) => combination.id === spin.combinationID))) {
    throw new Error("The original 162-0 draft catalog is unavailable.");
  }
  return original;
}

export async function loadCatalog({ url }) {
  try {
    return await fetchCatalog(url || LOCAL_FALLBACK);
  } catch (networkError) {
    if (!url || url === LOCAL_FALLBACK) throw networkError;
    return fetchCatalog(LOCAL_FALLBACK);
  }
}

export const localCatalogURL = LOCAL_FALLBACK;
