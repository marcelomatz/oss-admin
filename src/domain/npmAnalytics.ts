/**
 * Layer 1 — Pure NPM download aggregation (`@loccal/*`).
 * Deterministic over the real `api.npmjs.org/downloads/range` payload. Zero DOM/HTTP.
 */
import { NpmDailyPoint, NpmPackageTelemetry, NpmTelemetry } from "./models";

export const TRACKED_NPM_PACKAGES = [
  "@loccal/ui",
  "@loccal/core",
  "@loccal/react",
  "@loccal/vue",
  "@loccal/svelte",
  "@loccal/angular",
] as const;

export const NPM_DAILY_WINDOW = 365;

export function npmPackageUrl(name: string): string {
  return `https://www.npmjs.com/package/${name}`;
}

function sumLast(rows: NpmDailyPoint[], days: number): number {
  return rows.slice(-days).reduce((s, r) => s + r.downloads, 0);
}

/** Builds per-package stats from up to a year of daily rows (ascending by day). */
export function buildNpmPackageStats(
  name: string,
  latestVersion: string,
  rows: NpmDailyPoint[],
  error?: string
): NpmPackageTelemetry {
  const clean = rows
    .filter((r) => r && typeof r.day === "string")
    .map((r) => ({ day: r.day, downloads: Math.max(0, Number(r.downloads) || 0) }))
    .sort((a, b) => a.day.localeCompare(b.day));
  return {
    name,
    latestVersion,
    url: npmPackageUrl(name),
    lastDay: sumLast(clean, 1),
    lastWeek: sumLast(clean, 7),
    lastMonth: sumLast(clean, 30),
    lastYear: clean.reduce((s, r) => s + r.downloads, 0),
    daily: clean.slice(-NPM_DAILY_WINDOW),
    ...(error ? { error } : {}),
  };
}

export type NpmGranularity = "day" | "week" | "month" | "year";
/** Janela em dias (contando até o último dia com dados). `0` = todo o histórico disponível. */
export type NpmWindowDays = 30 | 90 | 180 | 365 | 0;

export interface NpmBucket {
  /** Chave estável do período: `YYYY-MM-DD` (dia/semana, segunda-feira), `YYYY-MM` ou `YYYY`. */
  key: string;
  /** Primeiro dia do período (`YYYY-MM-DD`). */
  start: string;
  /** Último dia do período (`YYYY-MM-DD`). */
  end: string;
  downloads: number;
  /** Período não totalmente coberto pelos dados (semana/mês/ano em andamento ou cortado pela janela). */
  partial: boolean;
}

export const DAY_MS = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseDay(day: string): number | null {
  if (!ISO_DAY.test(day)) return null;
  const t = Date.parse(`${day}T00:00:00Z`);
  return Number.isNaN(t) ? null : t;
}

function fmtDay(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

function bucketRange(t: number, g: NpmGranularity): { key: string; start: number; end: number } {
  const d = new Date(t);
  switch (g) {
    case "day":
      return { key: fmtDay(t), start: t, end: t };
    case "week": {
      const start = t - ((d.getUTCDay() + 6) % 7) * DAY_MS; // segunda-feira ISO
      return { key: fmtDay(start), start, end: start + 6 * DAY_MS };
    }
    case "month": {
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth();
      return {
        key: `${y}-${String(m + 1).padStart(2, "0")}`,
        start: Date.UTC(y, m, 1),
        end: Date.UTC(y, m + 1, 0),
      };
    }
    default: {
      const y = d.getUTCFullYear();
      return { key: String(y), start: Date.UTC(y, 0, 1), end: Date.UTC(y, 11, 31) };
    }
  }
}

/**
 * Agrega linhas diárias em dia/semana ISO/mês/ano. Puro e determinístico.
 * Linhas com data inválida são ignoradas; dias repetidos são somados.
 */
export function bucketDownloads(rows: NpmDailyPoint[], granularity: NpmGranularity): NpmBucket[] {
  const parsed: Array<{ t: number; n: number }> = [];
  for (const r of rows) {
    const t = r && typeof r.day === "string" ? parseDay(r.day) : null;
    if (t !== null) parsed.push({ t, n: Math.max(0, Number(r.downloads) || 0) });
  }
  if (parsed.length === 0) return [];
  let first = Infinity;
  let last = -Infinity;
  const acc = new Map<string, { start: number; end: number; downloads: number }>();
  for (const { t, n } of parsed) {
    first = Math.min(first, t);
    last = Math.max(last, t);
    const b = bucketRange(t, granularity);
    const cur = acc.get(b.key);
    if (cur) cur.downloads += n;
    else acc.set(b.key, { start: b.start, end: b.end, downloads: n });
  }
  return [...acc.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      key,
      start: fmtDay(v.start),
      end: fmtDay(v.end),
      downloads: v.downloads,
      partial: v.start < first || v.end > last,
    }));
}

export interface NpmPeriodView {
  buckets: NpmBucket[];
  total: number;
  /** Total da janela imediatamente anterior, de mesmo tamanho; `null` quando não há dados suficientes. */
  previousTotal: number | null;
  /** Variação percentual contra a janela anterior; `null` quando indefinida. */
  deltaPct: number | null;
}

/**
 * Recorta a janela, agrega e compara com o período anterior.
 * `packageName` vazio/nulo soma todos os pacotes (alinhado por dia).
 */
export function selectNpmPeriod(
  npm: NpmTelemetry | undefined | null,
  opts: { granularity: NpmGranularity; windowDays: NpmWindowDays | number; packageName?: string | null }
): NpmPeriodView {
  const pkgs = (npm?.packages ?? []).filter((p) => !opts.packageName || p.name === opts.packageName);
  const byDay = new Map<string, number>();
  for (const p of pkgs) {
    for (const d of p.daily) byDay.set(d.day, (byDay.get(d.day) ?? 0) + d.downloads);
  }
  const all = [...byDay.entries()]
    .map(([day, downloads]) => ({ day, downloads }))
    .filter((r) => parseDay(r.day) !== null)
    .sort((a, b) => a.day.localeCompare(b.day));
  if (all.length === 0) return { buckets: [], total: 0, previousTotal: null, deltaPct: null };

  const lastT = parseDay(all[all.length - 1].day) as number;
  const firstT = parseDay(all[0].day) as number;
  const sum = (rs: NpmDailyPoint[]) => rs.reduce((s, r) => s + r.downloads, 0);

  if (opts.windowDays === 0) {
    return { buckets: bucketDownloads(all, opts.granularity), total: sum(all), previousTotal: null, deltaPct: null };
  }
  const from = lastT - (opts.windowDays - 1) * DAY_MS;
  const prevFrom = from - opts.windowDays * DAY_MS;
  const inWindow = all.filter((r) => (parseDay(r.day) as number) >= from);
  const prevRows = all.filter((r) => {
    const t = parseDay(r.day) as number;
    return t >= prevFrom && t < from;
  });
  const total = sum(inWindow);
  // Só compara quando a janela anterior está totalmente coberta pelos dados.
  const hasPrev = prevFrom >= firstT;
  const previousTotal = hasPrev ? sum(prevRows) : null;
  const deltaPct = previousTotal && previousTotal > 0 ? ((total - previousTotal) / previousTotal) * 100 : null;
  return { buckets: bucketDownloads(inWindow, opts.granularity), total, previousTotal, deltaPct };
}

export interface NpmSummary {
  lastDay: number;
  lastWeek: number;
  lastMonth: number;
  lastYear: number;
  /** Série diária somada entre todos os pacotes, alinhada por dia. */
  labels: string[];
  series: number[];
  topPackage: NpmPackageTelemetry | null;
}

export function computeNpmSummary(npm: NpmTelemetry | undefined | null): NpmSummary {
  const pkgs = npm?.packages ?? [];
  const byDay = new Map<string, number>();
  for (const p of pkgs) {
    for (const d of p.daily) byDay.set(d.day, (byDay.get(d.day) ?? 0) + d.downloads);
  }
  const labels = [...byDay.keys()].sort();
  const top = pkgs.reduce<NpmPackageTelemetry | null>(
    (best, p) => (!best || p.lastMonth > best.lastMonth ? p : best),
    null
  );
  return {
    lastDay: pkgs.reduce((s, p) => s + p.lastDay, 0),
    lastWeek: pkgs.reduce((s, p) => s + p.lastWeek, 0),
    lastMonth: pkgs.reduce((s, p) => s + p.lastMonth, 0),
    lastYear: pkgs.reduce((s, p) => s + p.lastYear, 0),
    labels,
    series: labels.map((l) => byDay.get(l) ?? 0),
    topPackage: top && top.lastMonth > 0 ? top : null,
  };
}
