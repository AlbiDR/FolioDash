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
  | { readonly name: "connection" };

/** Reads the address fragment. Anything unknown, including a malformed fund identifier, is the overview. */
export function routeFrom(hash: string): Route {
  if (hash === "#expenses") return { name: "expenses" };
  if (hash === "#activity") return { name: "activity" };
  if (hash === "#import") return { name: "import" };
  if (hash === "#history") return { name: "history" };
  if (hash === "#connection") return { name: "connection" };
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
