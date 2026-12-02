export const SYNC_TTL_MS = 60 * 60 * 1000;
export const RETRY_MS = 60 * 1000;
export const TIMEOUT_MS = 4000;

export function easternDateKey(milliseconds) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date(milliseconds));
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function untilEasternMidnight(milliseconds) {
  const day = easternDateKey(milliseconds);
  let low = milliseconds, high = milliseconds + 26 * 60 * 60 * 1000;
  while (high - low > 100) {
    const mid = Math.floor((low + high) / 2);
    if (easternDateKey(mid) === day) low = mid; else high = mid;
  }
  return Math.max(100, high - milliseconds + 100);
}

// One anchor and in-flight request per JS session; never changes Date.now().
export function createDailyClock({ loadTime, monotonic = () => performance.now(), wallNow = () => Date.now() }) {
  let anchor = null, settled = false, pending = null, nextSync = -Infinity, timer = null;
  const listeners = new Set();
  const now = () => anchor ? anchor.server + Math.max(0, monotonic() - anchor.mono) : wallNow();
  const date = () => settled ? easternDateKey(now()) : null;
  const notify = () => { for (const listener of listeners) listener(); };
  const schedule = () => {
    clearTimeout(timer);
    if (!listeners.size || !settled) return;
    const delay = Math.min(untilEasternMidnight(now()), Math.max(100, nextSync - monotonic()));
    timer = setTimeout(() => { notify(); void sync(); }, delay);
  };
  function sync({ force = false } = {}) {
    if (pending) return pending;
    if (!force && settled && monotonic() < nextSync) { notify(); schedule(); return Promise.resolve(now()); }
    pending = (async () => {
      const started = monotonic();
      const controller = new AbortController();
      let timeout;
      try {
        const server = await Promise.race([
          Promise.resolve().then(() => loadTime(controller.signal)),
          new Promise((_, reject) => { timeout = setTimeout(() => { controller.abort(); reject(new Error("Clock timeout")); }, TIMEOUT_MS); }),
        ]);
        const ended = monotonic();
        if (!Number.isFinite(server) || server < Date.UTC(2020, 0, 1) || ended < started) throw new Error("Invalid server time");
        anchor = { server: server + (ended - started) / 2, mono: ended };
        nextSync = ended + SYNC_TTL_MS;
      } catch {
        // Retain a good anchor. On a first-ever offline launch, use ET device
        // time provisionally rather than blocking authentication or cached play.
        nextSync = monotonic() + RETRY_MS;
      } finally {
        clearTimeout(timeout);
        settled = true;
        pending = null;
        notify();
        schedule();
      }
      return now();
    })();
    return pending;
  }
  return {
    now, date, sync,
    isAuthoritative: () => Boolean(anchor),
    subscribe(listener) { listeners.add(listener); schedule(); return () => { listeners.delete(listener); if (!listeners.size) clearTimeout(timer); }; },
  };
}
