/**
 * Layer 4 — NPM Downloads Section (`@loccal/*`)
 * Real download counters from the public npm registry API — zero synthetic data.
 */
import { matzIcon } from "@matz/ui/icons";
import { renderInteractiveAreaChart } from "@matz/ui/analytics";
import { computeNpmSummary, NpmTelemetry, trText, UiLocale } from "../domain";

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

      <div id="chart-npm-area"></div>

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
  const summary = computeNpmSummary(npm);
  const labels = summary.labels.length >= 2 ? summary.labels : ["—", "—"];
  const data = summary.series.length >= 2 ? summary.series : [0, 0];
  renderInteractiveAreaChart(mount, {
    title: trText(locale, "Downloads Diários no NPM (90 dias)", "Daily NPM Downloads (90 days)", "Descargas Diarias en NPM (90 días)"),
    subtitle: trText(
      locale,
      "Soma de todos os pacotes @loccal/* (passe o cursor para inspecionar)",
      "Sum of all @loccal/* packages (hover to inspect)",
      "Suma de todos los paquetes @loccal/* (pase el cursor para inspeccionar)"
    ),
    labels,
    unit: " dl",
    series: [{ name: "npm", color: "#cb3837", data }],
  } as Parameters<typeof renderInteractiveAreaChart>[1]);
}
