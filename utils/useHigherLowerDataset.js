"use client";
import { useCallback, useEffect, useState } from "react";
import { useRemoteConfigString } from "./remoteConfig";
import { HIGHER_LOWER_FILE_FLAG_KEY, HIGHER_LOWER_DEFAULT_FILE, sanitizeHigherLowerFileName,
  fetchHigherLowerDataset, validateHigherLowerDataset } from "../app/utils/higherLowerDataset.js";
const CACHE_KEY = "diamond_higher_lower_dataset_v1";
const sha256 = async (raw) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
  new TextEncoder().encode(raw))), b => b.toString(16).padStart(2, "0")).join("");
export default function useHigherLowerDataset() {
  const remote = useRemoteConfigString(HIGHER_LOWER_FILE_FLAG_KEY, HIGHER_LOWER_DEFAULT_FILE);
  const selectedFileName = sanitizeHigherLowerFileName(remote.value);
  const [payload, setPayload] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [retry, setRetry] = useState(0);
  const refresh = useCallback(() => { void remote.refresh(); setRetry(n => n + 1); }, [remote.refresh]);
  useEffect(() => {
    if (remote.loading) return;
    let cancelled = false;
    const load = async () => {
      let cached;
      try {
        cached = JSON.parse(localStorage.getItem(CACHE_KEY));
        if (cached) validateHigherLowerDataset(cached.dataset);
      } catch { cached = null; }
      if (cached) setPayload(cached);
      if (cached?.fileName === selectedFileName && retry === 0) { setLoading(false); setError(null); return; }
      setLoading(true);
      try {
        const dataset = await fetchHigherLowerDataset(selectedFileName, { sha256 });
        if (cancelled) return;
        const next = { dataset, fileName: selectedFileName, fetchedAt: Date.now() };
        setPayload(next); setError(null);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(next)); } catch { /* Play remains available if storage is full. */ }
      } catch (failure) { if (!cancelled) setError(failure); }
      finally { if (!cancelled) setLoading(false); }
    };
    void load();
    return () => { cancelled = true; };
  }, [remote.loading, selectedFileName, retry]);
  const resolved = loading || remote.loading ? null : payload;
  return { higherLowerPlayers: resolved?.dataset.players || [], metadata: resolved?.dataset.metadata || null,
    loading: loading || remote.loading, error: resolved ? null : error, refreshError: error, refresh,
    lastFetched: payload?.fetchedAt || null, selectedFileName, activeFileName: payload?.fileName || null };
}
