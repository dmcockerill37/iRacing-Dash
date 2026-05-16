/** URL `tab` query values for the dashboard (bookmarkable). */
export const DASH_TAB_VALUES = [
  "overview",
  "tracks",
  "cars",
  "series",
  "last-sessions",
  "explorer",
] as const;

export type DashboardTabId = (typeof DASH_TAB_VALUES)[number];

const LEGACY_TAB: Record<string, DashboardTabId> = {
  races: "last-sessions",
  history: "explorer",
};

/** Accepts current and legacy tab names from URLs. */
export function parseDashboardTabParam(raw: string | null | undefined): DashboardTabId {
  if (!raw) return "overview";
  if (LEGACY_TAB[raw]) return LEGACY_TAB[raw];
  if ((DASH_TAB_VALUES as readonly string[]).includes(raw)) return raw as DashboardTabId;
  return "overview";
}

/** iRating chart internal series key → race row `category` string used in StatsExplorer filters. */
export const CHART_KEY_TO_EXPLORER_CATEGORY: Record<string, string> = {
  oval: "Oval",
  road: "Sports Car",
  sportsCar: "Formula Car",
};

/** Build dashboard href preserving existing search params where useful. */
export function dashboardHref(
  tab: DashboardTabId,
  opts?: { categories?: string[] }
): string {
  const params = new URLSearchParams();
  params.set("tab", tab);
  if (opts?.categories?.length) {
    for (const c of opts.categories) {
      params.append("category", c);
    }
  }
  return `/?${params.toString()}`;
}

export function formatAccountSubtitle(): string {
  const id = process.env.IRACING_CUSTOMER_ID?.trim();
  if (!id) return "Connected · configure IRACING_CUSTOMER_ID for this build";
  const digits = id.replace(/\D/g, "");
  const last4 = digits.slice(-4);
  if (last4.length === 4) return `Connected · account ending in ${last4}`;
  return "Connected";
}

export function formatDataUpdatedLabel(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return "";
  }
}
