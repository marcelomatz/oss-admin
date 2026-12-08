// Vercel Cron target (see `crons` in vercel.json): stores the day's cumulative GitHub download
// counters so the dashboard can derive real per-day/week/month/year deltas.
// If CRON_SECRET is set, Vercel sends it as `Authorization: Bearer <secret>` and it is enforced.

import { collectTelemetry } from "./_lib/telemetry.mjs";
import { cumulativeRecord, saveSnapshot, storeEnabled, utcDay, writesAllowed } from "./_lib/store.mjs";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers?.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ ok: false, error: "unauthorized" });
  }
  if (!storeEnabled()) {
    return res.status(503).json({ ok: false, error: "history store not configured" });
  }
  if (!writesAllowed()) {
    return res.status(200).json({ ok: false, skipped: true, reason: "history is written by production deployments only" });
  }
  try {
    const payload = await collectTelemetry();
    const record = cumulativeRecord(payload.projects);
    if (Object.keys(record).length === 0) {
      return res.status(502).json({ ok: false, error: "no GitHub download counters collected" });
    }
    const day = utcDay();
    await saveSnapshot(day, record);
    return res.status(200).json({ ok: true, day, repos: Object.keys(record).length });
  } catch (err) {
    return res.status(500).json({ ok: false, error: String(err?.message || err) });
  }
}
