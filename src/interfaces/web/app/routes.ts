import { parseFundId } from "../../../core/values/isin";

export type Route =
  | { readonly name: "overview" }
  | { readonly name: "expenses" }
  | { readonly name: "activity" }
  | { readonly name: "months" }
  | { readonly name: "checkpoints" }
  | { readonly name: "fund"; readonly isin: string }
  | { readonly name: "import" }
  | { readonly name: "history" }
  /** Your data; `row` is the row a link leads to, opened. */
  | { readonly name: "connection"; readonly row?: "prices" };

/** Market prices on Your data, opened. */
export const PRICES_HREF = "#connection/prices";

/** Reads the address fragment. Anything unknown, including a malformed fund identifier, is the overview. */
export function routeFrom(hash: string): Route {
  if (hash === "#expenses") return { name: "expenses" };
  if (hash === "#activity") return { name: "activity" };
  if (hash === "#import") return { name: "import" };
  if (hash === "#history") return { name: "history" };
  if (hash === "#connection") return { name: "connection" };
  if (hash === PRICES_HREF) return { name: "connection", row: "prices" };
  if (hash === "#months") return { name: "months" };
  if (hash === "#checkpoints") return { name: "checkpoints" };
  if (hash.startsWith("#fund/")) {
    const isin = parseFundId(hash.slice("#fund/".length));
    if (isin !== null) return { name: "fund", isin };
  }
  return { name: "overview" };
}

/** Which main navigation entry a route belongs to: detail screens belong to the portfolio, and importing a history belongs to Import. */
export function navEntryOf(route: Route): "overview" | "expenses" | "activity" | "import" | "history" | "connection" {
  if (route.name === "months" || route.name === "fund" || route.name === "checkpoints") return "overview";
  return route.name === "history" ? "import" : route.name;
}

export function hrefOf(route: Route): string {
  if (route.name === "fund") return `#fund/${route.isin}`;
  return route.name === "connection" && route.row === "prices" ? PRICES_HREF : `#${route.name}`;
}

/** The screens that open from another one, and so have an arrow back in the title bar. */
const isDetail = (route: Route): boolean =>
  route.name === "months" || route.name === "fund" || route.name === "checkpoints";

/**
 * The way that led to a screen, from a screen of the main navigation to the one shown. A screen already on it is gone back
 * to, so two screens that open each other never send a person in circles.
 */
export function trailTo(trail: readonly Route[], next: Route): readonly Route[] {
  if (!isDetail(next)) return [next];
  const before = trail.findIndex((route) => hrefOf(route) === hrefOf(next));
  return before < 0 ? [...trail, next] : trail.slice(0, before + 1);
}

/** The screen one step back, or null on a screen of the main navigation. One opened by its address goes back to Portfolio. */
export function behind(trail: readonly Route[]): Route | null {
  const shown = trail.at(-1);
  if (shown === undefined || !isDetail(shown)) return null;
  return trail.at(-2) ?? { name: "overview" };
}
