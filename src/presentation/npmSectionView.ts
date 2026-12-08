/**
 * Layer 4 — NPM Downloads Section (`@loccal/*`)
 * Real download counters from the public npm registry API — zero synthetic data.
 */
import { matzIcon } from "@matz/ui/icons";
import { renderInteractiveAreaChart } from "@matz/ui/analytics";
import {
  computeNpmSummary,
  NpmBucket,
  NpmGranularity,
  NpmTelemetry,
  NpmWindowDays,
  selectNpmPeriod,
  trText,
  UiLocale,
} from "../domain";

const GRANULARITIES: NpmGranularity[] = ["day", "week", "month", "year"];
const WINDOWS: NpmWindowDays[] = [30, 90, 180, 365, 0];
const STORAGE_KEY = "oss-admin:npm-period";

interface NpmViewState {
  granularity: NpmGranularity;
  windowDays: NpmWindowDays;
  packageName: string;
}

function loadViewState(): NpmViewState {
  const fallback: NpmViewState = { granularity: "day", windowDays: 90, packageName: "" };
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null") as Partial<NpmViewState> | null;
    if (!raw) return fallback;
    return {
      granularity: GRANULARITIES.includes(raw.granularity as NpmGranularity) ? (raw.granularity as NpmGranularity) : fallback.granularity,
      windowDays: WINDOWS.includes(raw.windowDays as NpmWindowDays) ? (raw.windowDays as NpmWindowDays) : fallback.windowDays,
      packageName: typeof raw.packageName === "string" ? raw.packageName : "",
    };
  } catch {
    return fallback;
  }
}

let viewState: NpmViewState = loadViewState();

function saveViewState(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(viewState));
  } catch {
    /* storage indisponível: preferência vale apenas na sessão */
  }
}

function granularityLabel(g: NpmGranularity, locale: UiLocale): string {
  switch (g) {
    case "day":
      return trText(locale, "Dia", "Day", "Día");
    case "week":
      return trText(locale, "Semana", "Week", "Semana");
    case "month":
      return trText(locale, "Mês", "Month", "Mes");
    default:
      return trText(locale, "Ano", "Year", "Año");
  }
}

function windowLabel(w: NpmWindowDays, locale: UiLocale): string {
  if (w === 0) return trText(locale, "Tudo", "All", "Todo");
  if (w === 365) return trText(locale, "12 meses", "12 months", "12 meses");
  return trText(locale, `${w} dias`, `${w} days`, `${w} días`);
}

function bucketLabel(b: NpmBucket, g: NpmGranularity, locale: UiLocale): string {
  const d = new Date(`${b.start}T00:00:00Z`);
  const base =
    g === "year"
      ? b.key
      : g === "month"
      ? d.toLocaleDateString(locale, { month: "short", year: "2-digit", timeZone: "UTC" })
      : d.toLocaleDateString(locale, { day: "2-digit", month: "short", timeZone: "UTC" });
  return b.partial && g !== "day" ? `${base}*` : base;
}

function escHtml(val: string | number): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderNpmSection(npm: NpmTelemetry | undefined, locale: UiLocale): string {
  if (!npm || npm.packages.length === 0) return "";
  const summary = computeNpmSummary(npm);
  const maxMonth = Math.max(...npm.packages.map((p) => p.lastMonth), 1);
  const fmt = (n: number) => n.toLocaleString(locale);

  const kpis: Array<[string, number]> = [
    [trText(locale, "Último dia", "Last day", "Último día"), summary.lastDay],
    [trText(locale, "Últimos 7 dias", "Last 7 days", "Últimos 7 días"), summary.lastWeek],
    [trText(locale, "Últimos 30 dias", "Last 30 days", "Últimos 30 días"), summary.lastMonth],
    [trText(locale, "Últimos 12 meses", "Last 12 months", "Últimos 12 meses"), summary.lastYear],
  ];

  const rows = [...npm.packages]
    .sort((a, b) => b.lastMonth - a.lastMonth)
    .map((p) => {
      const pct = Math.round((p.lastMonth / maxMonth) * 100);
      return `
        <tr>
          <td>
            <a class="oss-npm-name" href="${escHtml(p.url)}" target="_blank" rel="noopener noreferrer">${matzIcon("package", 13)} <span>${escHtml(p.name)}</span></a>
            ${p.error ? `<span class="matz-badge" style="font-size:10px;margin-left:6px;" title="${escHtml(p.error)}">${trText(locale, "indisponível", "unavailable", "no disponible")}</span>` : ""}
          </td>
          <td class="matz-tabular">${p.latestVersion ? escHtml(p.latestVersion) : "—"}</td>
          <td class="matz-tabular">${fmt(p.lastDay)}</td>
          <td class="matz-tabular">${fmt(p.lastWeek)}</td>
          <td class="matz-tabular">
            <span class="oss-npm-bar"><span style="width:${pct}%"></span></span>
            ${fmt(p.lastMonth)}
          </td>
          <td class="matz-tabular">${fmt(p.lastYear)}</td>
        </tr>`;
    })
    .join("");

  return `
    <section class="oss-section" id="npm">
      <div class="oss-section-head">
        <div>
          <div class="oss-section-eyebrow">${matzIcon("package", 13)} NPM</div>
          <h2 class="oss-section-title">${trText(locale, "Downloads dos Pacotes Loccal UI no NPM", "Loccal UI Package Downloads on NPM", "Descargas de Paquetes Loccal UI en NPM")}</h2>
          <p class="oss-section-desc">
            ${trText(
              locale,
              "Contadores reais da API pública do registry npm para os pacotes @loccal/*. Os números do npm têm defasagem de cerca de um dia.",
              "Real counters from the public npm registry API for the @loccal/* packages. npm figures lag by about one day.",
              "Contadores reales de la API pública del registry npm para los paquetes @loccal/*. Las cifras de npm tienen un retraso de aproximadamente un día."
            )}
          </p>
        </div>
        <span class="matz-badge matz-tabular">${npm.packages.length} ${trText(locale, "pacotes", "packages", "paquetes")}</span>
      </div>

      <div class="oss-npm-kpis">
        ${kpis
          .map(
            ([label, val]) => `
          <div class="matz-card matz-beam-top oss-npm-kpi">
            <span class="oss-npm-kpi-label">${escHtml(label)}</span>
            <span class="oss-npm-kpi-val matz-tabular">${fmt(val)}</span>
          </div>`
          )
          .join("")}
      </div>

      <div class="oss-chart-controls oss-npm-controls">
        <div class="oss-chart-mode-pills" role="group" aria-label="${trText(locale, "Granularidade", "Granularity", "Granularidad")}">
          ${GRANULARITIES.map(
            (g) =>
              `<button type="button" class="oss-mode-pill${g === viewState.granularity ? " is-active" : ""}" data-npm-gran="${g}">${granularityLabel(g, locale)}</button>`
          ).join("")}
        </div>
        <div class="oss-chart-mode-pills" role="group" aria-label="${trText(locale, "Janela", "Window", "Ventana")}">
          ${WINDOWS.map(
            (w) =>
              `<button type="button" class="oss-mode-pill${w === viewState.windowDays ? " is-active" : ""}" data-npm-window="${w}">${windowLabel(w, locale)}</button>`
          ).join("")}
        </div>
        <select class="oss-npm-select" id="npm-package-filter" aria-label="${trText(locale, "Pacote", "Package", "Paquete")}">
          <option value="">${trText(locale, "Todos os pacotes", "All packages", "Todos los paquetes")}</option>
          ${npm.packages
            .map(
              (p) =>
                `<option value="${escHtml(p.name)}"${p.name === viewState.packageName ? " selected" : ""}>${escHtml(p.name)}</option>`
            )
            .join("")}
        </select>
        <span class="oss-npm-period-total matz-tabular" id="npm-period-total"></span>
      </div>

      <div id="chart-npm-area"></div>
      <p class="oss-npm-partial-note" id="npm-partial-note" hidden>${trText(
        locale,
        "* período parcial (em andamento ou cortado pela janela)",
        "* partial period (in progress or cut by the window)",
        "* período parcial (en curso o cortado por la ventana)"
      )}</p>

      <div class="matz-card matz-beam-top oss-npm-table-card">
        <table class="oss-npm-table">
          <thead>
            <tr>
              <th>${trText(locale, "Pacote", "Package", "Paquete")}</th>
              <th>${trText(locale, "Versão", "Version", "Versión")}</th>
              <th>${trText(locale, "Dia", "Day", "Día")}</th>
              <th>${trText(locale, "7 dias", "7 days", "7 días")}</th>
              <th>${trText(locale, "30 dias", "30 days", "30 días")}</th>
              <th>${trText(locale, "12 meses", "12 months", "12 meses")}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>
  `;
}

export function mountNpmChart(root: ParentNode, npm: NpmTelemetry | undefined, locale: UiLocale): void {
  const mount = root.querySelector<HTMLElement>("#chart-npm-area");
  if (!mount || !npm) return;
  if (viewState.packageName && !npm.packages.some((p) => p.name === viewState.packageName)) {
    viewState.packageName = "";
  }

  const draw = () => {
    const g = viewState.granularity;
    const period = selectNpmPeriod(npm, {
      granularity: g,
      windowDays: viewState.windowDays,
      packageName: viewState.packageName || null,
    });
    const labels = period.buckets.map((b) => bucketLabel(b, g, locale));
    const data = period.buckets.map((b) => b.downloads);
    const padded = data.length >= 2 ? { labels, data } : { labels: [labels[0] ?? "—", labels[0] ?? "—"], data: [data[0] ?? 0, data[0] ?? 0] };

    const gTitle: Record<NpmGranularity, string> = {
      day: trText(locale, "Diários", "Daily", "Diarias"),
      week: trText(locale, "Semanais", "Weekly", "Semanales"),
      month: trText(locale, "Mensais", "Monthly", "Mensuales"),
      year: trText(locale, "Anuais", "Yearly", "Anuales"),
    };
    renderInteractiveAreaChart(mount, {
      title: `${trText(locale, "Downloads", "Downloads", "Descargas")} ${gTitle[g]} NPM · ${windowLabel(viewState.windowDays, locale)}`,
      subtitle: viewState.packageName
        ? viewState.packageName
        : trText(
            locale,
            "Soma de todos os pacotes @loccal/* (passe o cursor para inspecionar)",
            "Sum of all @loccal/* packages (hover to inspect)",
            "Suma de todos los paquetes @loccal/* (pase el cursor para inspeccionar)"
          ),
      labels: padded.labels,
      unit: " dl",
      series: [{ name: "npm", color: "#cb3837", data: padded.data }],
    } as Parameters<typeof renderInteractiveAreaChart>[1]);

    const totalEl = root.querySelector<HTMLElement>("#npm-period-total");
    if (totalEl) {
      const delta =
        period.deltaPct === null
          ? ""
          : ` · ${period.deltaPct >= 0 ? "+" : ""}${period.deltaPct.toFixed(1)}% ${trText(locale, "vs período anterior", "vs previous period", "vs período anterior")}`;
      totalEl.textContent = `${period.total.toLocaleString(locale)} dl${delta}`;
    }
    const note = root.querySelector<HTMLElement>("#npm-partial-note");
    if (note) note.hidden = !(g !== "day" && period.buckets.some((b) => b.partial));
  };

  const setActive = (attr: string, value: string) => {
    root.querySelectorAll<HTMLButtonElement>(`[${attr}]`).forEach((b) => {
      b.classList.toggle("is-active", b.getAttribute(attr) === value);
    });
  };

  root.querySelectorAll<HTMLButtonElement>("[data-npm-gran]").forEach((btn) => {
    btn.addEventListener("click", () => {
      viewState.granularity = btn.dataset.npmGran as NpmGranularity;
      setActive("data-npm-gran", viewState.granularity);
      saveViewState();
      draw();
    });
  });
  root.querySelectorAll<HTMLButtonElement>("[data-npm-window]").forEach((btn) => {
    btn.addEventListener("click", () => {
      viewState.windowDays = Number(btn.dataset.npmWindow) as NpmWindowDays;
      setActive("data-npm-window", String(viewState.windowDays));
      saveViewState();
      draw();
    });
  });
  root.querySelector<HTMLSelectElement>("#npm-package-filter")?.addEventListener("change", (e) => {
    viewState.packageName = (e.target as HTMLSelectElement).value;
    saveViewState();
    draw();
  });

  draw();
}
