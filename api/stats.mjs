// Vercel Serverless Endpoint (`/api/stats` -> rewritten from `/api/oss/stats`)
// Serves 100% genuine GitHub repository + full release asset telemetry with edge caching.
// When the history store is configured, also records the day's first snapshot opportunistically.

import { collectTelemetry } from "./_lib/telemetry.mjs";
import { cumulativeRecord, saveSnapshotIfMissing, storeEnabled, utcDay } from "./_lib/store.mjs";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const forceRefresh = req.query?.refresh === "1";
  const payload = await collectTelemetry();

  if (storeEnabled()) {
    try {
      const record = cumulativeRecord(payload.projects);
      if (Object.keys(record).length > 0) await saveSnapshotIfMissing(utcDay(), record);
    } catch {
      // history is best-effort; never break the live dashboard
    }
  }

  if (!forceRefresh) {
    res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
  } else {
    res.setHeader("Cache-Control", "no-store");
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(200).json(payload);
}
