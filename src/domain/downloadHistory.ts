/**
 * Layer 1 — Pure download-history engine.
 * Turns the daily cumulative GitHub snapshots into real per-day deltas and merges them with the
 * npm daily series into one ecosystem timeline. Zero DOM/HTTP, zero synthetic data: periods that
 * were not observed simply have no value.
 */
import {
  bucketDownloads,
  DAY_MS,
  NpmGranularity,
  NpmBucket,
  NpmWindowDays,
  parseDay,
} from "./npmAnalytics";
import { NpmDailyPoint, NpmTelemetry } from "./models";

/** One stored reading: cumulative GitHub release downloads per repository on a UTC day. */
export interface GithubHistoryDay {
  day: string;
  repos: Record<string, number>;
}

export interface GithubHistory {
  /** `false` when the backend has no history store configured. */
  enabled: boolean;
  days: GithubHistoryDay[];
  error?: string;
}

export interface GithubDailyDelta {
  day: string;
  perRepo: Record<string, number>;
}

/** Source id used for the npm series next to GitHub repositories (`owner/name`). */
export const NPM_SOURCE = "npm";

/**
 * Differences between consecutive cumulative readings. The first reading of a repository is only
 * a baseline (no delta). The baseline never decreases, so a partial/failed GitHub read followed by
 * a recovery cannot be double counted; downloads of a gap between two readings land on the later day.
 */
export function githubDailyDeltas(history: GithubHistoryDay[]): GithubDailyDelta[] {
  const sorted = [...history]
    .filter((h) => h && parseDay(h.day) !== null && h.repos)
    .sort((a, b) => a.day.localeCompare(b.day));
  const baseline = new Map<string, number>();
  const out: GithubDailyDelta[] = [];
  sorted.forEach((snap, idx) => {
    const perRepo: Record<string, number> = {};
    for (const [repo, raw] of Object.entries(snap.repos)) {
      const cur = Math.max(0, Number(raw) || 0);
      const base = baseline.get(repo);
      if (base !== undefined) perRepo[repo] = Math.max(0, cur - base);
      baseline.set(repo, Math.max(base ?? 0, cur));
    }
    if (idx > 0) out.push({ day: snap.day, perRepo });
  });
  return out;
}

export interface EcosystemBucket extends NpmBucket {
  total: number;
  bySource: Record<string, number>;
}

export interface EcosystemView {
  buckets: EcosystemBucket[];
  /** Sources present in the view, in display order. */
  sources: string[];
  /** Window total per source. */
  totals: Record<string, number>;
  total: number;
  previousTotal: number | null;
  deltaPct: number | null;
  /** First day with a stored GitHub reading (the per-day GitHub series starts after it). */
  githubSince: string | null;
  /** Number of days with at least one GitHub delta. */
  githubObservedDays: number;
}

export interface EcosystemOptions {
  npm: NpmTelemetry | undefined | null;
  history: GithubHistory | null | undefined;
  /** Repos to list (stable order). History repos not listed are appended. */
  repos: string[];
  granularity: NpmGranularity;
  windowDays: NpmWindowDays | number;
  /** Restrict to a single repository (hides npm). `null` = whole ecosystem. */
  repo?: string | null;
}

function sumRows(rows: NpmDailyPoint[]): number {
  return rows.reduce((s, r) => s + r.downloads, 0);
}

export function buildEcosystemView(opts: EcosystemOptions): EcosystemView {
  const deltas = githubDailyDeltas(opts.history?.days ?? []);
  const githubSince = opts.history?.days.length
    ? [...opts.history.days].map((d) => d.day).sort()[0] ?? null
    : null;

  const repoSet = new Set(opts.repos);
  for (const d of deltas) for (const r of Object.keys(d.perRepo)) repoSet.add(r);

  const rowsBySource = new Map<string, NpmDailyPoint[]>();
  const wantedRepos = opts.repo ? [opts.repo] : [...repoSet];
  for (const repo of wantedRepos) {
    rowsBySource.set(
      repo,
      deltas
        .filter((d) => d.perRepo[repo] !== undefined)
        .map((d) => ({ day: d.day, downloads: d.perRepo[repo] }))
    );
  }
  if (!opts.repo) {
    const byDay = new Map<string, number>();
    for (const p of opts.npm?.packages ?? []) {
      for (const d of p.daily) byDay.set(d.day, (byDay.get(d.day) ?? 0) + d.downloads);
    }
    rowsBySource.set(
      NPM_SOURCE,
      [...byDay.entries()]
        .filter(([day]) => parseDay(day) !== null)
        .map(([day, downloads]) => ({ day, downloads }))
        .sort((a, b) => a.day.localeCompare(b.day))
    );
  }

  const sources = [...rowsBySource.keys()];
  const empty: EcosystemView = {
    buckets: [],
    sources,
    totals: Object.fromEntries(sources.map((s) => [s, 0])),
    total: 0,
    previousTotal: null,
    deltaPct: null,
    githubSince,
    githubObservedDays: deltas.length,
  };

  const allRows = [...rowsBySource.values()].flat();
  if (allRows.length === 0) return empty;
  const lastT = Math.max(...allRows.map((r) => parseDay(r.day) as number));
  const w = opts.windowDays;
  const from = w === 0 ? -Infinity : lastT - (w - 1) * DAY_MS;
  const inWindow = (r: NpmDailyPoint) => (parseDay(r.day) as number) >= from;

  const windowed = new Map<string, NpmDailyPoint[]>();
  for (const [src, rows] of rowsBySource) windowed.set(src, rows.filter(inWindow));

  const union = new Map<string, number>();
  for (const rows of windowed.values()) {
    for (const r of rows) union.set(r.day, (union.get(r.day) ?? 0) + r.downloads);
  }
  const skeleton = bucketDownloads(
    [...union.entries()].map(([day, downloads]) => ({ day, downloads })),
    opts.granularity
  );
  const perSource = new Map<string, Map<string, number>>();
  for (const [src, rows] of windowed) {
    perSource.set(src, new Map(bucketDownloads(rows, opts.granularity).map((b) => [b.key, b.downloads])));
  }
  const buckets: EcosystemBucket[] = skeleton.map((b) => {
    const bySource: Record<string, number> = {};
    for (const src of sources) bySource[src] = perSource.get(src)?.get(b.key) ?? 0;
    return { ...b, bySource, total: b.downloads };
  });

  const totals = Object.fromEntries(sources.map((s) => [s, sumRows(windowed.get(s) ?? [])]));
  const total = Object.values(totals).reduce((s, n) => s + n, 0);

  let previousTotal: number | null = null;
  if (w !== 0) {
    const prevFrom = from - w * DAY_MS;
    let covered = true;
    let prev = 0;
    for (const rows of rowsBySource.values()) {
      if (rows.length === 0) continue;
      const firstT = parseDay(rows[0].day) as number;
      if (firstT > prevFrom) covered = false;
      prev += sumRows(rows.filter((r) => (parseDay(r.day) as number) >= prevFrom && (parseDay(r.day) as number) < from));
    }
    previousTotal = covered ? prev : null;
  }
  const deltaPct = previousTotal && previousTotal > 0 ? ((total - previousTotal) / previousTotal) * 100 : null;

  return { buckets, sources, totals, total, previousTotal, deltaPct, githubSince, githubObservedDays: deltas.length };
}
