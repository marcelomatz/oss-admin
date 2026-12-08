// Vercel Serverless Endpoint (`/api/history` -> rewritten from `/api/oss/history`)
// Serves the daily cumulative GitHub download snapshots; the client derives per-period deltas.

import { loadHistory, storeEnabled } from "./_lib/store.mjs";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (!storeEnabled()) {
    res.setHeader("Cache-Control", "public, s-maxage=300");
    return res.status(200).json({ enabled: false, days: [] });
  }
  try {
    const days = await loadHistory();
    res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
    return res.status(200).json({ enabled: true, days });
  } catch (err) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).json({ enabled: true, days: [], error: String(err?.message || err) });
  }
}
