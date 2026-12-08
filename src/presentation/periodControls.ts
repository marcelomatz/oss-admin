/**
 * Layer 4 — shared period controls (granularity + window) used by the NPM section and the hero.
 */
import { NpmBucket, NpmGranularity, NpmWindowDays, trText, UiLocale } from "../domain";

export const GRANULARITIES: NpmGranularity[] = ["day", "week", "month", "year"];
export const WINDOWS: NpmWindowDays[] = [30, 90, 180, 365, 0];

export interface PeriodState {
  granularity: NpmGranularity;
  windowDays: NpmWindowDays;
}

export function loadPeriodState(storageKey: string, fallback: PeriodState): PeriodState {
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || "null") as Partial<PeriodState> | null;
    if (!raw) return { ...fallback };
    return {
      granularity: GRANULARITIES.includes(raw.granularity as NpmGranularity) ? (raw.granularity as NpmGranularity) : fallback.granularity,
      windowDays: WINDOWS.includes(raw.windowDays as NpmWindowDays) ? (raw.windowDays as NpmWindowDays) : fallback.windowDays,
    };
  } catch {
    return { ...fallback };
  }
}

export function granularityLabel(g: NpmGranularity, locale: UiLocale): string {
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

export function windowLabel(w: NpmWindowDays, locale: UiLocale): string {
  if (w === 0) return trText(locale, "Tudo", "All", "Todo");
  if (w === 365) return trText(locale, "12 meses", "12 months", "12 meses");
  return trText(locale, `${w} dias`, `${w} days`, `${w} días`);
}

/** Axis/tooltip label of a bucket; partial periods get a trailing `*` (except single days). */
export function bucketLabel(b: Pick<NpmBucket, "key" | "start" | "partial">, g: NpmGranularity, locale: UiLocale): string {
  const d = new Date(`${b.start}T00:00:00Z`);
  const base =
    g === "year"
      ? b.key
      : g === "month"
      ? d.toLocaleDateString(locale, { month: "short", year: "2-digit", timeZone: "UTC" })
      : d.toLocaleDateString(locale, { day: "2-digit", month: "short", timeZone: "UTC" });
  return b.partial && g !== "day" ? `${base}*` : base;
}

/** Pill groups for granularity and window, bound through `data-<prefix>-gran` / `data-<prefix>-window`. */
export function renderPeriodPills(prefix: string, state: PeriodState, locale: UiLocale): string {
  const gran = GRANULARITIES.map(
    (g) =>
      `<button type="button" class="oss-mode-pill${g === state.granularity ? " is-active" : ""}" data-${prefix}-gran="${g}">${granularityLabel(g, locale)}</button>`
  ).join("");
  const win = WINDOWS.map(
    (w) =>
      `<button type="button" class="oss-mode-pill${w === state.windowDays ? " is-active" : ""}" data-${prefix}-window="${w}">${windowLabel(w, locale)}</button>`
  ).join("");
  return `
    <div class="oss-chart-mode-pills" role="group" aria-label="${trText(locale, "Granularidade", "Granularity", "Granularidad")}">${gran}</div>
    <div class="oss-chart-mode-pills" role="group" aria-label="${trText(locale, "Janela", "Window", "Ventana")}">${win}</div>`;
}

/** Binds the pill groups; `onChange` runs after the state mutates and the active pills are updated. */
export function bindPeriodPills(
  root: ParentNode,
  prefix: string,
  state: PeriodState,
  onChange: () => void
): void {
  const setActive = (attr: string, value: string) => {
    root.querySelectorAll<HTMLButtonElement>(`[${attr}]`).forEach((b) => {
      b.classList.toggle("is-active", b.getAttribute(attr) === value);
    });
  };
  root.querySelectorAll<HTMLButtonElement>(`[data-${prefix}-gran]`).forEach((btn) => {
    btn.addEventListener("click", () => {
      state.granularity = btn.getAttribute(`data-${prefix}-gran`) as NpmGranularity;
      setActive(`data-${prefix}-gran`, state.granularity);
      onChange();
    });
  });
  root.querySelectorAll<HTMLButtonElement>(`[data-${prefix}-window]`).forEach((btn) => {
    btn.addEventListener("click", () => {
      state.windowDays = Number(btn.getAttribute(`data-${prefix}-window`)) as NpmWindowDays;
      setActive(`data-${prefix}-window`, String(state.windowDays));
      onChange();
    });
  });
}
