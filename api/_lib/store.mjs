// Minimal Redis REST client (Upstash / Vercel KV) — zero dependencies.
// Env (any pair works): UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
//                       KV_REST_API_URL + KV_REST_API_TOKEN (Vercel KV integration)

const HISTORY_KEY = "oss:gh:cumulative";

function config() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "";
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "";
  return url && token ? { url: url.replace(/\/+$/, ""), token } : null;
}

export function storeEnabled() {
  return config() !== null;
}

async function command(args) {
  const cfg = config();
  if (!cfg) throw new Error("store not configured");
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(8000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data.error || `store HTTP ${res.status}`);
  return data.result;
}

/**
 * Only production deployments may write history, so staging/preview deployments sharing the same
 * Redis never touch the production series. Reads stay available in every environment.
 */
export function writesAllowed() {
  return process.env.VERCEL_ENV === "production";
}

/** UTC day (`YYYY-MM-DD`) of a timestamp. */
export function utcDay(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/**
 * Builds the compact cumulative record of a telemetry payload: `{ repo: totalDownloads }`.
 * Repos with 0 downloads are skipped: 0 is indistinguishable from a failed GitHub fetch, and a
 * bogus 0 would turn the next real reading into a huge fake delta.
 */
export function cumulativeRecord(projects) {
  const rec = {};
  for (const p of projects || []) {
    const total = Number(p.totalDownloads) || 0;
    if (p.repo && total > 0) rec[p.repo] = total;
  }
  return rec;
}

/** Overwrites the day's record (used by the daily cron: the last reading of the day wins). */
export async function saveSnapshot(day, record) {
  if (!writesAllowed()) return false;
  await command(["HSET", HISTORY_KEY, day, JSON.stringify(record)]);
  return true;
}

/** Writes the day's record only when none exists yet (opportunistic capture from `/api/stats`). */
export async function saveSnapshotIfMissing(day, record) {
  if (!writesAllowed()) return false;
  return (await command(["HSETNX", HISTORY_KEY, day, JSON.stringify(record)])) === 1;
}

/** Returns `[{ day, repos }]` ascending by day. */
export async function loadHistory() {
  const flat = (await command(["HGETALL", HISTORY_KEY])) || [];
  const days = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    try {
      const repos = JSON.parse(flat[i + 1]);
      if (repos && typeof repos === "object") days.push({ day: String(flat[i]), repos });
    } catch {
      // skip corrupt entry
    }
  }
  return days.sort((a, b) => a.day.localeCompare(b.day));
}
