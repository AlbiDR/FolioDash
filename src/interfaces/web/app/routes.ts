import { parseFundId } from "../../../core/values/isin";
import { reportHref, reportsHref } from "../presentation/links/report-link";

export type Route =
  | { readonly name: "overview" }
  | { readonly name: "expenses" }
  /** `month`, such as `2026-12`, is the month a report leads to. */
  | { readonly name: "activity"; readonly month?: string }
  /** Every month in a list, of all funds or of one. */
  | { readonly name: "reports"; readonly fund?: string }
  /** One month, named by the month it reports and never by its day, which a new statement or price can change. */
  | { readonly name: "report"; readonly month: string }
  | { readonly name: "checkpoints" }
  | { readonly name: "fund"; readonly isin: string }
  | { readonly name: "import" }
  | { readonly name: "history" }
  /** Your data; `row` is the row a link leads to, opened. */
  | { readonly name: "connection"; readonly row?: "prices" };

export type NavEntry = "overview" | "reports" | "expenses" | "activity" | "import" | "connection";

/** Market prices on Your data, opened. */
export const PRICES_HREF = "#connection/prices";

const MONTH = /^\d{4}-(?:0[1-9]|1[0-2])$/;

/** What an address says after the name of its page, or null when it names another page. */
function partAfter(hash: string, page: string): string | null {
  return hash.startsWith(`#${page}/`) ? hash.slice(page.length + 2) : null;
}

/** Reads the address fragment. Anything unknown, including a malformed fund identifier, is the overview. */
export function routeFrom(hash: string): Route {
  if (hash === "#expenses") return { name: "expenses" };
  if (hash === "#activity") return { name: "activity" };
  if (hash === "#import") return { name: "import" };
  if (hash === "#history") return { name: "history" };
  if (hash === "#connection") return { name: "connection" };
  if (hash === PRICES_HREF) return { name: "connection", row: "prices" };
  // The page's address until January 2027, which people may have saved.
  if (hash === "#reports" || hash === "#months") return { name: "reports" };
  if (hash === "#checkpoints") return { name: "checkpoints" };
  const activity = partAfter(hash, "activity");
  if (activity !== null) return MONTH.test(activity) ? { name: "activity", month: activity } : { name: "activity" };
  const report = partAfter(hash, "reports");
  if (report !== null) {
    if (MONTH.test(report)) return { name: "report", month: report };
    const fund = parseFundId(report.startsWith("fund/") ? report.slice("fund/".length) : "");
    return fund === null ? { name: "reports" } : { name: "reports", fund };
  }
  const isin = parseFundId(partAfter(hash, "fund") ?? "");
  return isin === null ? { name: "overview" } : { name: "fund", isin };
}

/**
 * Which navigation entry a route belongs to: detail screens belong to the portfolio, and importing a history belongs to
 * Import. Reports lies inside Portfolio, and only the sidebar lists it (app-model.ts, `NAV`).
 */
export function navEntryOf(route: Route): NavEntry {
  switch (route.name) {
    case "report":
      return "reports";
    case "fund":
    case "checkpoints":
      return "overview";
    case "history":
      return "import";
    default:
      return route.name;
  }
}

export function hrefOf(route: Route): string {
  switch (route.name) {
    case "fund":
      return `#fund/${route.isin}`;
    case "report":
      return reportHref(route.month);
    case "reports":
      return reportsHref(route.fund);
    case "activity":
      return route.month === undefined ? "#activity" : `#activity/${route.month}`;
    case "connection":
      return route.row === "prices" ? PRICES_HREF : "#connection";
    default:
      return `#${route.name}`;
  }
}

/**
 * What tells one thing on screen from another: a fund from the next fund, and a month from the next month. Two addresses of
 * one page that only open another row of it are the same.
 */
export function subjectOf(route: Route): string {
  if (route.name === "fund") return `fund ${route.isin}`;
  return route.name === "report" ? `report ${route.month}` : route.name;
}

/** Whether the address names a fund or a month, which another session may not have. */
export const isOfSession = (route: Route): boolean =>
  route.name === "fund" || route.name === "report" || (route.name === "reports" && route.fund !== undefined);

/** A step from one month to another, or from one fund to another in the list: the page stays and its figures change. */
export const isStep = (from: Route, to: Route): boolean =>
  from.name === to.name && (to.name === "report" || to.name === "reports");

/** The screens that open from another one, and so have an arrow back in the title bar. */
const isDetail = (route: Route): boolean =>
  ["reports", "report", "fund", "checkpoints"].includes(route.name) ||
  (route.name === "activity" && route.month !== undefined);

/**
 * The way that led to a screen, from a screen of the main navigation to the one shown. A screen already on it is gone back
 * to, so two screens that open each other never send a person in circles. A step to another month takes the place of the
 * month before it, so the way back from a report is one press however many months were looked at.
 */
export function trailTo(trail: readonly Route[], next: Route): readonly Route[] {
  if (!isDetail(next)) return [next];
  const before = trail.findIndex((route) => hrefOf(route) === hrefOf(next));
  if (before >= 0) return trail.slice(0, before + 1);
  const last = trail.at(-1);
  return [...(last !== undefined && isStep(last, next) ? trail.slice(0, -1) : trail), next];
}

/**
 * The screen one step back, or null on a screen of the main navigation. One opened by its address goes back to the list it
 * is in, or to Portfolio.
 */
export function behind(trail: readonly Route[]): Route | null {
  const shown = trail.at(-1);
  if (shown === undefined || !isDetail(shown)) return null;
  return trail.at(-2) ?? { name: shown.name === "report" ? "reports" : "overview" };
}
