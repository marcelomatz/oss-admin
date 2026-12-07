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

export const NPM_DAILY_WINDOW = 90;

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
