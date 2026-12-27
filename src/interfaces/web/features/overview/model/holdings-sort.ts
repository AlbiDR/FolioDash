import type { OverviewFund } from "./overview-model";

export type HoldingsSortKey = "name" | "value" | "share" | "gainPercent" | "gain" | "netInvested";
export interface HoldingsSort {
  readonly key: HoldingsSortKey;
  readonly direction: "asc" | "desc";
}

/** The orders people ask for, as the choices of the sort control at every width. */
export const SORT_CHOICES: readonly HoldingsSort[] = [
  { key: "name", direction: "asc" },
  { key: "value", direction: "desc" },
  { key: "share", direction: "desc" },
  { key: "gainPercent", direction: "desc" },
  { key: "gainPercent", direction: "asc" },
  { key: "gain", direction: "desc" },
  { key: "netInvested", direction: "desc" },
];

/** What each sort field is called, in the words the sort control and its announcements use. */
export const SORT_LABELS: Readonly<Record<HoldingsSortKey, string>> = {
  name: "Fund",
  value: "Value",
  share: "Share",
  gainPercent: "Gain %",
  gain: "Gain",
  netInvested: "Net invested",
};

/** The words a sort announces and the sort control shows, for example "Value, highest first". */
export function describeSort(sort: HoldingsSort | null): string {
  if (sort === null) return "Default order";
  if (sort.key === "name") return sort.direction === "asc" ? "Fund, A to Z" : "Fund, Z to A";
  return `${SORT_LABELS[sort.key]}, ${sort.direction === "desc" ? "highest first" : "lowest first"}`;
}

function figure(fund: OverviewFund, key: Exclude<HoldingsSortKey, "name">): number | null {
  const latest = fund.latest;
  if (latest === null) return null;
  switch (key) {
    case "value":
      return Number(latest.value);
    case "share":
      return latest.share;
    case "gainPercent":
      return latest.gainPercent;
    case "gain":
      return Number(latest.gain);
    case "netInvested":
      // A sold fund is ordered by the figure its card shows.
      return Number(fund.status === "closed" ? latest.totalInvested : latest.netInvested);
  }
}

/**
 * Orders what is shown, never what is calculated. Funds you have sold stay after the held ones, and a fund
 * without a figure stays after those that have one, in either direction. A null sort keeps the incoming order.
 */
export function sortHoldings(funds: readonly OverviewFund[], sort: HoldingsSort | null): OverviewFund[] {
  if (sort === null) return [...funds];
  const sign = sort.direction === "asc" ? 1 : -1;
  return funds
    .map((fund, index) => ({ fund, index }))
    .sort((a, b) => {
      const closed = Number(a.fund.status === "closed") - Number(b.fund.status === "closed");
      if (closed !== 0) return closed;
      if (sort.key === "name") return sign * a.fund.name.localeCompare(b.fund.name, "en") || a.index - b.index;
      const left = figure(a.fund, sort.key);
      const right = figure(b.fund, sort.key);
      if (left === null || right === null) return left === right ? a.index - b.index : left === null ? 1 : -1;
      return sign * (left - right) || a.index - b.index;
    })
    .map((entry) => entry.fund);
}
