import { describe, expect, it } from "vitest";
import {
  buildPermanentLatestAssetUrl,
  classifyAssetOS,
  classifyPackageKind,
  cleanSha256Digest,
  computeRealAnalytics,
  countCoveredPlatformSlots,
  formatBytesHuman,
  getOfficialSiteUrl,
  inspectLatestPlatformCoverage,
  normalizeUiLocale,
  ProjectTelemetry,
} from "./index";

describe("Layer 1 — Pure Deterministic Analytics Engine", () => {
  it("classifies real desktop release binaries by OS and package format", () => {
    expect(classifyAssetOS("writtt-windows-amd64-installer.exe")).toBe("Windows");
    expect(classifyPackageKind("writtt-windows-amd64-installer.exe")).toBe("installer");

    expect(classifyAssetOS("writtt-windows-amd64.exe")).toBe("Windows");
    expect(classifyPackageKind("writtt-windows-amd64.exe")).toBe("portable");

    expect(classifyAssetOS("writtt-macos-universal.dmg")).toBe("macOS");
    expect(classifyPackageKind("writtt-macos-universal.dmg")).toBe("installer");

    expect(classifyAssetOS("writtt-macos-universal.zip")).toBe("macOS");
    expect(classifyPackageKind("writtt-macos-universal.zip")).toBe("archive");

    expect(classifyAssetOS("writtt-linux-amd64.tar.gz")).toBe("Linux");
    expect(classifyPackageKind("writtt-linux-amd64.tar.gz")).toBe("archive");

    expect(classifyAssetOS("byCode-linux-amd64")).toBe("Linux");
    expect(classifyPackageKind("byCode-linux-amd64")).toBe("portable");
  });

  it("preserves zero-download newly published binaries in platform coverage and asset counts", () => {
    const sampleProject: ProjectTelemetry = {
      repo: "marcelomatz/writtt",
      info: {
        name: "writtt",
        fullName: "marcelomatz/writtt",
        description: "Estúdio editorial offline",
        homepage: "https://www.writtt.com",
        stars: 12,
        forks: 2,
        watchers: 4,
        openIssues: 1,
        sizeKb: 4200,
        language: "Go",
        license: "MIT",
        defaultBranch: "master",
        createdAt: "2026-01-01T00:00:00Z",
        pushedAt: "2026-11-25T12:00:00Z",
        url: "https://github.com/marcelomatz/writtt",
      },
      totalDownloads: 100,
      totalBytesTransferred: 100 * 10 * 1024 * 1024,
      releases: [
        {
          id: 2,
          tag: "v0.2.0",
          name: "Writtt v0.2.0",
          publishedAt: "2026-11-25T10:00:00Z",
          prerelease: false,
          author: "marcelomatz",
          url: "https://github.com/marcelomatz/writtt/releases/tag/v0.2.0",
          body: "## Novidades",
          totalDownloads: 0,
          totalBytesTransferred: 0,
          assets: [
            {
              id: 201,
              name: "writtt-windows-amd64-installer.exe",
              os: "Windows",
              kind: "installer",
              sizeBytes: 12 * 1024 * 1024,
              downloads: 0,
              contentType: "application/octet-stream",
              digest: "sha256:abcdef1234567890",
              downloadUrl: "https://github.com/marcelomatz/writtt/releases/download/v0.2.0/writtt-windows-amd64-installer.exe",
              updatedAt: "2026-11-25T10:00:00Z",
            },
            {
              id: 202,
              name: "writtt-windows-amd64.exe",
              os: "Windows",
              kind: "portable",
              sizeBytes: 11 * 1024 * 1024,
              downloads: 0,
              contentType: "application/octet-stream",
              digest: "sha256:123456abcdef",
              downloadUrl: "https://github.com/marcelomatz/writtt/releases/download/v0.2.0/writtt-windows-amd64.exe",
              updatedAt: "2026-11-25T10:00:00Z",
            },
            {
              id: 203,
              name: "writtt-macos-universal.dmg",
              os: "macOS",
              kind: "installer",
              sizeBytes: 18 * 1024 * 1024,
              downloads: 0,
              contentType: "application/octet-stream",
              digest: "sha256:99887766",
              downloadUrl: "https://github.com/marcelomatz/writtt/releases/download/v0.2.0/writtt-macos-universal.dmg",
              updatedAt: "2026-11-25T10:00:00Z",
            },
            {
              id: 204,
              name: "writtt-macos-universal.zip",
              os: "macOS",
              kind: "archive",
              sizeBytes: 17 * 1024 * 1024,
              downloads: 0,
              contentType: "application/zip",
              digest: "sha256:55443322",
              downloadUrl: "https://github.com/marcelomatz/writtt/releases/download/v0.2.0/writtt-macos-universal.zip",
              updatedAt: "2026-11-25T10:00:00Z",
            },
            {
              id: 205,
              name: "writtt-linux-amd64.tar.gz",
              os: "Linux",
              kind: "archive",
              sizeBytes: 10 * 1024 * 1024,
              downloads: 0,
              contentType: "application/gzip",
              digest: "sha256:11223344",
              downloadUrl: "https://github.com/marcelomatz/writtt/releases/download/v0.2.0/writtt-linux-amd64.tar.gz",
              updatedAt: "2026-11-25T10:00:00Z",
            },
          ],
        },
        {
          id: 1,
          tag: "v0.1.0",
          name: "Writtt v0.1.0",
          publishedAt: "2026-11-15T10:00:00Z",
          prerelease: false,
          author: "marcelomatz",
          url: "https://github.com/marcelomatz/writtt/releases/tag/v0.1.0",
          body: "## Primeira versão",
          totalDownloads: 100,
          totalBytesTransferred: 100 * 10 * 1024 * 1024,
          assets: [
            {
              id: 101,
              name: "writtt-windows-amd64.exe",
              os: "Windows",
              kind: "portable",
              sizeBytes: 10 * 1024 * 1024,
              downloads: 100,
              contentType: "application/octet-stream",
              digest: "",
              downloadUrl: "https://github.com/marcelomatz/writtt/releases/download/v0.1.0/writtt-windows-amd64.exe",
              updatedAt: "2026-11-15T10:00:00Z",
            },
          ],
        },
      ],
    };

    const cov = inspectLatestPlatformCoverage(sampleProject.releases[0]);
    expect(countCoveredPlatformSlots(cov)).toBe(5);

    const summary = computeRealAnalytics([sampleProject], null, "pt-BR");
    expect(summary.totalDownloads).toBe(100);
    expect(summary.totalReleases).toBe(2);
    expect(summary.totalAssetsPublished).toBe(6);
    expect(summary.verifiedDigestAssetsCount).toBe(5);
    expect(summary.averageDownloadsPerRelease).toBe(50);
    expect(summary.averageReleaseCadenceDays).toBe(10);
    expect(summary.latestRelease?.tag).toBe("v0.2.0");
    expect(summary.chronologicalSeries.labels).toEqual(["WT v0.1.0", "WT v0.2.0"]);
    expect(summary.chronologicalSeries.downloads).toEqual([100, 0]);
  });

  it("enforces official custom domains instead of stale vercel.app URLs", () => {
    const heapiProj: ProjectTelemetry = {
      repo: "marcelomatz/Heapi",
      info: {
        name: "Heapi",
        fullName: "marcelomatz/Heapi",
        description: "",
        homepage: "https://heapi-website.vercel.app/pt",
        stars: 2,
        forks: 0,
        watchers: 1,
        openIssues: 0,
        sizeKb: 1000,
        language: "Go",
        license: "MIT",
        defaultBranch: "main",
        createdAt: "",
        pushedAt: "",
        url: "https://github.com/marcelomatz/Heapi",
      },
      totalDownloads: 10,
      totalBytesTransferred: 0,
      releases: [],
    };
    expect(getOfficialSiteUrl(heapiProj)).toBe("https://heapi.marcelomatz.com.br/");
  });

  it("handles completely empty or zero-download snapshots without NaN or fake baselines", () => {
    const summary = computeRealAnalytics([], null, normalizeUiLocale("es"));
    expect(summary.totalDownloads).toBe(0);
    expect(summary.totalBytesTransferred).toBe(0);
    expect(summary.averageDownloadsPerRelease).toBe(0);
    expect(summary.averageReleaseCadenceDays).toBeNull();
    expect(summary.latestRelease).toBeNull();
    expect(summary.topAsset).toBeNull();
    expect(formatBytesHuman(0)).toBe("0 B");
    expect(cleanSha256Digest("sha256:deadbeef")).toBe("deadbeef");
    expect(buildPermanentLatestAssetUrl("marcelomatz/writtt", "writtt-windows-amd64-installer.exe")).toBe(
      "https://github.com/marcelomatz/writtt/releases/latest/download/writtt-windows-amd64-installer.exe"
    );
  });
});

describe("NPM downloads aggregation", () => {
  it("sums day/week/month/year windows and keeps a 90-day series", async () => {
    const { buildNpmPackageStats, computeNpmSummary } = await import("./index");
    const rows = Array.from({ length: 120 }, (_, i) => ({
      day: `2026-01-${String(i + 1).padStart(3, "0")}`,
      downloads: i + 1,
    }));
    const pkg = buildNpmPackageStats("@loccal/ui", "0.5.0", rows.reverse());
    expect(pkg.lastDay).toBe(120);
    expect(pkg.lastWeek).toBe(120 + 119 + 118 + 117 + 116 + 115 + 114);
    expect(pkg.lastYear).toBe((120 * 121) / 2);
    expect(pkg.daily).toHaveLength(120);
    expect(pkg.url).toBe("https://www.npmjs.com/package/@loccal/ui");

    const summary = computeNpmSummary({ fetchedAt: "", packages: [pkg, buildNpmPackageStats("@loccal/core", "", [])] });
    expect(summary.lastMonth).toBe(pkg.lastMonth);
    expect(summary.topPackage?.name).toBe("@loccal/ui");
    expect(summary.series).toHaveLength(120);
  });
});

describe("NPM period bucketing", () => {
  // 2026-01-01 (Thu) .. 2026-02-14 (Sat), 1 download per day => 45 days
  const rows = Array.from({ length: 45 }, (_, i) => ({
    day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
    downloads: 1,
  }));

  it("buckets by day, ISO week (Monday), month and year", async () => {
    const { bucketDownloads } = await import("./index");
    expect(bucketDownloads(rows, "day")).toHaveLength(45);

    const weeks = bucketDownloads(rows, "week");
    expect(weeks[0].key).toBe("2025-12-29"); // Monday before Thu 2026-01-01
    expect(weeks[0].downloads).toBe(4); // Thu..Sun
    expect(weeks[0].partial).toBe(true);
    expect(weeks[1].downloads).toBe(7);
    expect(weeks[1].partial).toBe(false);
    expect(weeks[weeks.length - 1].partial).toBe(true);

    const months = bucketDownloads(rows, "month");
    expect(months.map((m) => [m.key, m.downloads])).toEqual([
      ["2026-01", 31],
      ["2026-02", 14],
    ]);
    expect(months[0].partial).toBe(false);
    expect(months[1].partial).toBe(true);

    const years = bucketDownloads(rows, "year");
    expect(years).toHaveLength(1);
    expect(years[0].downloads).toBe(45);
  });

  it("ignores invalid dates, sums repeated days and keeps totals", async () => {
    const { bucketDownloads } = await import("./index");
    const out = bucketDownloads(
      [
        { day: "2026-03-02", downloads: 2 },
        { day: "2026-03-02", downloads: 3 },
        { day: "bad", downloads: 9 },
        { day: "2026-03-03", downloads: -4 },
      ],
      "month"
    );
    expect(out).toEqual([{ key: "2026-03", start: "2026-03-01", end: "2026-03-31", downloads: 5, partial: true }]);
  });

  it("selects a window, filters by package and compares with the previous window", async () => {
    const { buildNpmPackageStats, selectNpmPeriod } = await import("./index");
    const a = buildNpmPackageStats("@loccal/ui", "1", rows);
    const b = buildNpmPackageStats(
      "@loccal/core",
      "1",
      rows.map((r) => ({ ...r, downloads: 2 }))
    );
    const npm = { fetchedAt: "", packages: [a, b] };

    const both = selectNpmPeriod(npm, { granularity: "day", windowDays: 30, packageName: null });
    expect(both.total).toBe(30 * 3);
    expect(both.buckets).toHaveLength(30);

    const only = selectNpmPeriod(npm, { granularity: "month", windowDays: 7, packageName: "@loccal/core" });
    expect(only.total).toBe(14);

    // 45 days of data: previous 30-day window is not fully covered -> no delta
    expect(both.previousTotal).toBeNull();
    const week = selectNpmPeriod(npm, { granularity: "day", windowDays: 7, packageName: "@loccal/ui" });
    expect(week.previousTotal).toBe(7);
    expect(week.deltaPct).toBe(0);

    const all = selectNpmPeriod(npm, { granularity: "year", windowDays: 0 });
    expect(all.total).toBe(45 * 3);
    expect(selectNpmPeriod(null, { granularity: "day", windowDays: 30 }).buckets).toEqual([]);
  });
});

describe("GitHub download history", () => {
  const A = "marcelomatz/writtt";
  const B = "marcelomatz/myterm";

  it("derives per-day deltas, ignoring the baseline and never double counting a failed read", async () => {
    const { githubDailyDeltas } = await import("./index");
    const out = githubDailyDeltas([
      { day: "2026-03-03", repos: { [A]: 130, [B]: 10 } },
      { day: "2026-03-01", repos: { [A]: 100 } },
      { day: "2026-03-02", repos: { [A]: 110 } },
      { day: "2026-03-04", repos: { [A]: 90, [B]: 12 } }, // partial read of A (lower)
      { day: "2026-03-05", repos: { [A]: 135, [B]: 15 } }, // recovery: only +5 over the real max
    ]);
    expect(out.map((d) => d.day)).toEqual(["2026-03-02", "2026-03-03", "2026-03-04", "2026-03-05"]);
    expect(out[0].perRepo).toEqual({ [A]: 10 });
    expect(out[1].perRepo).toEqual({ [A]: 20 }); // B first seen -> baseline only
    expect(out[2].perRepo).toEqual({ [A]: 0, [B]: 2 });
    expect(out[3].perRepo).toEqual({ [A]: 5, [B]: 3 });
  });

  it("merges GitHub deltas with npm into one bucketed ecosystem view", async () => {
    const { buildEcosystemView, buildNpmPackageStats, NPM_SOURCE } = await import("./index");
    const npmRows = Array.from({ length: 10 }, (_, i) => ({
      day: new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10),
      downloads: 5,
    }));
    const npm = { fetchedAt: "", packages: [buildNpmPackageStats("@loccal/ui", "1", npmRows)] };
    const history = {
      enabled: true,
      days: [
        { day: "2026-03-08", repos: { [A]: 100 } },
        { day: "2026-03-09", repos: { [A]: 103 } },
        { day: "2026-03-10", repos: { [A]: 110 } },
      ],
    };
    const view = buildEcosystemView({ npm, history, repos: [A, B], granularity: "day", windowDays: 3 });
    expect(view.sources).toEqual([A, B, NPM_SOURCE]);
    expect(view.buckets).toHaveLength(3);
    expect(view.totals[NPM_SOURCE]).toBe(15);
    expect(view.totals[A]).toBe(10);
    expect(view.total).toBe(25);
    expect(view.githubSince).toBe("2026-03-08");
    expect(view.githubObservedDays).toBe(2);
    // GitHub has only 2 observed days: the previous 3-day window is not covered -> no delta
    expect(view.previousTotal).toBeNull();

    const single = buildEcosystemView({ npm, history, repos: [A, B], granularity: "month", windowDays: 0, repo: A });
    expect(single.sources).toEqual([A]);
    expect(single.total).toBe(10);

    const noHistory = buildEcosystemView({ npm, history: { enabled: false, days: [] }, repos: [A], granularity: "week", windowDays: 0 });
    expect(noHistory.totals[NPM_SOURCE]).toBe(50);
    expect(noHistory.githubSince).toBeNull();
  });

  it("compares with the previous window when every source covers it", async () => {
    const { buildEcosystemView } = await import("./index");
    const days = Array.from({ length: 9 }, (_, i) => ({
      day: new Date(Date.UTC(2026, 2, 1 + i)).toISOString().slice(0, 10),
      repos: { [A]: 100 + i * 10 },
    }));
    const view = buildEcosystemView({ npm: null, history: { enabled: true, days }, repos: [A], granularity: "day", windowDays: 4 });
    // deltas for Mar 2..9 = 8 days of 10; window = last 4 (40), previous 4 (40)
    expect(view.total).toBe(40);
    expect(view.previousTotal).toBe(40);
    expect(view.deltaPct).toBe(0);
  });
});
