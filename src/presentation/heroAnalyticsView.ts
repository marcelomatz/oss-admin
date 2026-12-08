/**
 * Layer 4 — Hero Download Analytics
 * One timeline for every real download: GitHub release deltas (from the daily snapshots) stacked
 * with npm daily counters. Day/week/month/year buckets, window filter, previous-period delta.
 */
import { matzIcon } from "@matz/ui/icons";
import {
  buildEcosystemView,
  EcosystemView,
  getDisplayName,
  getProductColor,
  GithubHistory,
  NPM_SOURCE,
  TelemetrySnapshot,
  trText,
  UiLocale,
} from "../domain";
import { bindPeriodPills, bucketLabel, loadPeriodState, renderPeriodPills, windowLabel } from "./periodControls";

const STORAGE_KEY = "oss-admin:hero-period";
const NPM_COLOR = "#cb3837";

const period = loadPeriodState(STORAGE_KEY, { granularity: "day", windowDays: 90 });
let countUpPlayed = false;

function esc(val: string | number): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sourceName(src: string): string {
  return src === NPM_SOURCE ? "NPM @loccal/*" : getDisplayName(src);
}

function sourceColor(src: string): string {
  return src === NPM_SOURCE ? NPM_COLOR : getProductColor(src);
}

function compact(n: number, locale: UiLocale): string {
  return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

function buildView(snapshot: TelemetrySnapshot, history: GithubHistory | null, repo: string | null): EcosystemView {
  return buildEcosystemView({
    npm: snapshot.npm,
    history,
    repos: snapshot.projects.map((p) => p.repo),
    granularity: period.granularity,
    windowDays: period.windowDays,
    repo,
  });
}

export function renderHeroAnalytics(
  snapshot: TelemetrySnapshot,
  history: GithubHistory | null,
  selectedRepo: string | null,
  locale: UiLocale
): string {
  const scoped = selectedRepo ? snapshot.projects.filter((p) => p.repo === selectedRepo) : snapshot.projects;
  const githubAllTime = scoped.reduce((s, p) => s + p.totalDownloads, 0);
  const npmYear = selectedRepo ? 0 : (snapshot.npm?.packages ?? []).reduce((s, p) => s + p.lastYear, 0);
  const allTime = githubAllTime + npmYear;
  const title = selectedRepo ? getDisplayName(selectedRepo) : trText(locale, "Todo o ecossistema", "Whole ecosystem", "Todo el ecosistema");

  return `
    <div class="matz-card matz-beam-top oss-hx" id="oss-hx">
      <div class="oss-hx-head">
        <div>
          <div class="oss-section-eyebrow">${matzIcon("chart-line", 13)} ${trText(locale, "Analytics de Downloads", "Download Analytics", "Analítica de Descargas")}</div>
          <h2 class="oss-hx-title">${esc(title)}</h2>
        </div>
        <div class="oss-hx-controls">${renderPeriodPills("hx", period, locale)}</div>
      </div>

      <div class="oss-hx-body">
        <div class="oss-hx-summary">
          <div class="oss-hx-label">${trText(locale, "Downloads no período", "Downloads in period", "Descargas en el período")}</div>
          <div class="oss-hx-big matz-heading-grad matz-tabular" id="hx-total">0</div>
          <div class="oss-hx-delta matz-tabular" id="hx-delta"></div>

          <div class="oss-hx-stats">
            <div class="oss-hx-stat">
              <span>${trText(locale, "GitHub acumulado", "GitHub all-time", "GitHub acumulado")}</span>
              <strong class="matz-tabular">${githubAllTime.toLocaleString(locale)}</strong>
            </div>
            ${
              selectedRepo
                ? ""
                : `<div class="oss-hx-stat">
                    <span>${trText(locale, "NPM 12 meses", "NPM 12 months", "NPM 12 meses")}</span>
                    <strong class="matz-tabular">${npmYear.toLocaleString(locale)}</strong>
                  </div>`
            }
            <div class="oss-hx-stat oss-hx-stat-wide">
              <span>${trText(locale, "Total combinado", "Combined total", "Total combinado")}</span>
              <strong class="matz-tabular">${allTime.toLocaleString(locale)}</strong>
            </div>
          </div>
        </div>

        <div class="oss-hx-chart-col">
          <div class="oss-hx-chart" id="hx-chart"></div>
          <div class="oss-hx-legend" id="hx-legend"></div>
        </div>
      </div>

      <p class="oss-hx-note" id="hx-note"></p>
    </div>
  `;
}

function drawChart(host: HTMLElement, view: EcosystemView, locale: UiLocale): void {
  const W = 760;
  const H = 250;
  const padL = 46;
  const padR = 10;
  const padT = 12;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const n = view.buckets.length;
  const activeSources = view.sources.filter((s) => (view.totals[s] ?? 0) > 0);

  if (n === 0 || view.total === 0) {
    host.innerHTML = `<div class="oss-hx-empty">${matzIcon("chart-line", 22)}<span>${trText(
      locale,
      "Ainda não há downloads observados neste período.",
      "No downloads observed in this period yet.",
      "Aún no hay descargas observadas en este período."
    )}</span></div>`;
    return;
  }

  const maxTotal = Math.max(...view.buckets.map((b) => b.total), 1);
  const top = niceCeil(maxTotal * 1.05);
  const slot = plotW / n;
  const gap = slot > 6 ? 2 : slot > 3 ? 1 : 0;
  const barW = Math.max(1, slot - gap);
  const yOf = (v: number) => padT + plotH - (v / top) * plotH;

  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((r) => {
      const y = padT + plotH * (1 - r);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--chart-grid)" stroke-dasharray="3 3"/>
        <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${compact(top * r, locale)}</text>`;
    })
    .join("");

  const bars = view.buckets
    .map((b, i) => {
      const x = padL + i * slot + gap / 2;
      let acc = 0;
      const segs = activeSources
        .map((src) => {
          const v = b.bySource[src] ?? 0;
          if (v <= 0) return "";
          const y1 = yOf(acc + v);
          const h = yOf(acc) - y1;
          acc += v;
          return `<rect x="${x.toFixed(2)}" y="${y1.toFixed(2)}" width="${barW.toFixed(2)}" height="${Math.max(h, 0.6).toFixed(2)}" fill="${sourceColor(src)}" opacity="${b.partial ? 0.55 : 0.92}"/>`;
        })
        .join("");
      return `<g class="oss-hx-col" data-i="${i}">${segs}</g>`;
    })
    .join("");

  const labelEvery = Math.max(1, Math.ceil(n / 7));
  const xLabels = view.buckets
    .map((b, i) => {
      if (i % labelEvery !== 0) return "";
      const x = padL + i * slot + slot / 2;
      return `<text x="${x.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="var(--text-muted)" font-size="10" font-family="var(--font-mono)">${esc(bucketLabel(b, period.granularity, locale))}</text>`;
    })
    .join("");

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" class="oss-hx-svg" role="img"
      aria-label="${trText(locale, "Downloads por período, empilhados por origem", "Downloads per period, stacked by source", "Descargas por período, apiladas por origen")}">
      ${grid}
      ${bars}
      ${xLabels}
      <rect id="hx-hover" x="0" y="${padT}" width="${slot.toFixed(2)}" height="${plotH}" fill="var(--accent)" opacity="0" pointer-events="none"/>
    </svg>
    <div class="oss-hx-tip" id="hx-tip"></div>
  `;

  const svg = host.querySelector<SVGSVGElement>("svg")!;
  const hover = host.querySelector<SVGRectElement>("#hx-hover")!;
  const tip = host.querySelector<HTMLDivElement>("#hx-tip")!;

  svg.addEventListener("mousemove", (e) => {
    const rect = svg.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.floor((relX - padL) / slot);
    if (i < 0 || i >= n) {
      svg.dispatchEvent(new Event("mouseleave"));
      return;
    }
    const b = view.buckets[i];
    hover.setAttribute("x", (padL + i * slot).toFixed(2));
    hover.setAttribute("opacity", "0.1");
    const rows = activeSources
      .filter((s) => (b.bySource[s] ?? 0) > 0)
      .map(
        (s) => `<div class="oss-hx-tip-row"><span><i style="background:${sourceColor(s)}"></i>${esc(sourceName(s))}</span><strong class="matz-tabular">${(b.bySource[s] ?? 0).toLocaleString(locale)}</strong></div>`
      )
      .join("");
    tip.innerHTML = `
      <div class="oss-hx-tip-head"><span class="matz-tabular">${esc(bucketLabel(b, period.granularity, locale))}</span>${
        b.partial && period.granularity !== "day"
          ? `<em>${trText(locale, "parcial", "partial", "parcial")}</em>`
          : ""
      }</div>
      ${rows || `<div class="oss-hx-tip-row"><span>—</span><strong>0</strong></div>`}
      <div class="oss-hx-tip-total"><span>Total</span><strong class="matz-tabular">${b.total.toLocaleString(locale)}</strong></div>`;
    const pct = ((padL + i * slot + slot / 2) / W) * 100;
    tip.style.left = `clamp(6px, calc(${pct}% - 80px), calc(100% - 176px))`;
    tip.style.opacity = "1";
  });
  svg.addEventListener("mouseleave", () => {
    hover.setAttribute("opacity", "0");
    tip.style.opacity = "0";
  });
}

function niceCeil(v: number): number {
  const exp = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1))));
  const f = v / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return Math.max(4, nice * exp);
}

function animateNumber(el: HTMLElement, target: number, locale: UiLocale): void {
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || countUpPlayed || target < 2) {
    el.textContent = target.toLocaleString(locale);
    return;
  }
  const start = performance.now();
  const dur = 900;
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = Math.round(target * eased).toLocaleString(locale);
    if (t < 1 && el.isConnected) requestAnimationFrame(step);
    else el.textContent = target.toLocaleString(locale);
  };
  requestAnimationFrame(step);
}

export function mountHeroAnalytics(
  root: ParentNode,
  snapshot: TelemetrySnapshot,
  history: GithubHistory | null,
  selectedRepo: string | null,
  locale: UiLocale
): void {
  const host = root.querySelector<HTMLElement>("#oss-hx");
  if (!host) return;
  const chart = host.querySelector<HTMLElement>("#hx-chart")!;
  const legend = host.querySelector<HTMLElement>("#hx-legend")!;
  const totalEl = host.querySelector<HTMLElement>("#hx-total")!;
  const deltaEl = host.querySelector<HTMLElement>("#hx-delta")!;
  const noteEl = host.querySelector<HTMLElement>("#hx-note")!;
  let first = true;

  const draw = () => {
    const view = buildView(snapshot, history, selectedRepo);
    drawChart(chart, view, locale);

    if (first) {
      animateNumber(totalEl, view.total, locale);
      countUpPlayed = true;
      first = false;
    } else {
      totalEl.textContent = view.total.toLocaleString(locale);
    }

    if (view.deltaPct === null) {
      deltaEl.className = "oss-hx-delta matz-tabular";
      deltaEl.textContent = `${windowLabel(period.windowDays, locale)}`;
    } else {
      const up = view.deltaPct >= 0;
      deltaEl.className = `oss-hx-delta matz-tabular ${up ? "is-up" : "is-down"}`;
      deltaEl.textContent = `${up ? "+" : "-"}${Math.abs(view.deltaPct).toFixed(1)}% ${trText(locale, "vs período anterior", "vs previous period", "vs período anterior")}`;
    }

    legend.innerHTML = view.sources
      .filter((s) => (view.totals[s] ?? 0) > 0)
      .sort((a, b) => view.totals[b] - view.totals[a])
      .map((s) => {
        const pct = view.total > 0 ? (view.totals[s] / view.total) * 100 : 0;
        return `<div class="oss-hx-leg">
          <span class="oss-hx-leg-name"><i style="background:${sourceColor(s)};box-shadow:0 0 8px ${sourceColor(s)}"></i>${esc(sourceName(s))}</span>
          <strong class="matz-tabular">${view.totals[s].toLocaleString(locale)}</strong>
          <span class="oss-hx-leg-bar"><span style="width:${pct.toFixed(1)}%;background:${sourceColor(s)}"></span></span>
          <small class="matz-tabular">${pct.toFixed(1)}%</small>
        </div>`;
      })
      .join("");

    const notes: string[] = [];
    if (!history?.enabled) {
      notes.push(
        trText(
          locale,
          "Histórico diário do GitHub ainda não está ativo neste ambiente (requer o armazenamento Redis da Vercel). Exibindo apenas NPM no tempo.",
          "GitHub daily history is not active in this environment (needs the Vercel Redis store). Showing NPM over time only.",
          "El historial diario de GitHub aún no está activo en este entorno (requiere el almacenamiento Redis de Vercel). Mostrando solo NPM en el tiempo."
        )
      );
    } else if (view.githubSince) {
      const since = new Date(`${view.githubSince}T00:00:00Z`).toLocaleDateString(locale, { timeZone: "UTC" });
      notes.push(
        trText(
          locale,
          `GitHub: histórico real coletado desde ${since} (${view.githubObservedDays} ${view.githubObservedDays === 1 ? "dia observado" : "dias observados"}); o passado anterior não é estimado. NPM: até 365 dias.`,
          `GitHub: real history collected since ${since} (${view.githubObservedDays} observed ${view.githubObservedDays === 1 ? "day" : "days"}); earlier data is never estimated. NPM: up to 365 days.`,
          `GitHub: historial real recopilado desde ${since} (${view.githubObservedDays} ${view.githubObservedDays === 1 ? "día observado" : "días observados"}); lo anterior no se estima. NPM: hasta 365 días.`
        )
      );
    } else {
      notes.push(
        trText(
          locale,
          "GitHub: a coleta diária começou agora; as barras do GitHub aparecem a partir da segunda leitura.",
          "GitHub: daily collection just started; GitHub bars appear from the second reading.",
          "GitHub: la recolección diaria acaba de empezar; las barras de GitHub aparecen desde la segunda lectura."
        )
      );
    }
    if (period.granularity !== "day" && view.buckets.some((b) => b.partial)) {
      notes.push(trText(locale, "* período parcial", "* partial period", "* período parcial"));
    }
    noteEl.textContent = notes.join("  ·  ");
  };

  bindPeriodPills(host, "hx", period, () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(period));
    } catch {
      /* storage indisponível */
    }
    draw();
  });
  draw();
}
