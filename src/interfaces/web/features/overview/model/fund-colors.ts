import type { FundColor } from "../../../presentation/fund-color";
import type { OverviewFund } from "./overview-model";

/**
 * Up to this many held funds, every number has a set of colors of its own: `--fund-1-1` to `--fund-24-24`. With more, the
 * last set goes on up to `FUND_COLOR_SLOTS` colors. After a change of either, run `npm run docs:fund-colors`.
 */
export const FUND_COLOR_SETS = 24;
export const FUND_COLOR_SLOTS = 40;

type FundHistory = Pick<OverviewFund, "isin" | "status" | "actions">;

/** Whether the fund is held at each statement. Without recorded actions only today's status is known. */
function heldAt(fund: FundHistory, statement: number): boolean {
  if (fund.actions === undefined) return fund.status !== "closed";
  const action = fund.actions[statement] ?? null;
  return action !== null && action !== "Close" && action !== "Closed";
}

/**
 * The shade of each of `count` sold funds in the order they were sold, 0 (strong) to 1 (soft). The shades are spread
 * evenly over the whole way, and taken from the strong half and the soft half in turn, so funds sold one after the other
 * are far apart: 4 funds get 0, 2/3, 1/3 and 1. The first fund ever sold always keeps the strong end.
 */
export function soldShades(count: number): readonly number[] {
  const softHalf = Math.ceil(count / 2);
  return Array.from({ length: count }, (_, order) => {
    const step = order % 2 === 0 ? order / 2 : softHalf + (order - 1) / 2;
    return count === 1 ? 0 : step / (count - 1);
  });
}

function readColors(funds: readonly FundHistory[]): ReadonlyMap<string, FundColor> {
  const statements = Math.max(1, ...funds.map((fund) => fund.actions?.length ?? 0));
  const held: string[] = [];
  const sold: { readonly isin: string; readonly after: number }[] = [];
  for (const fund of funds) {
    let last = statements - 1;
    while (last >= 0 && !heldAt(fund, last)) last--;
    if (last === statements - 1) held.push(fund.isin);
    // Closed with no sale in the recorded actions: gray too, after the others.
    else sold.push({ isin: fund.isin, after: last < 0 ? statements : last });
  }
  sold.sort((a, b) => a.after - b.after);
  const shades = soldShades(sold.length);
  const of = Math.min(held.length, FUND_COLOR_SETS);
  return new Map<string, FundColor>([
    ...held.map((isin, index) => [isin, { kind: "held", of, slot: (index % FUND_COLOR_SLOTS) + 1 }] as const),
    ...sold.map(({ isin }, order) => [isin, { kind: "sold", shade: shades[order] ?? 0 }] as const),
  ]);
}

const remembered = new WeakMap<readonly FundHistory[], ReadonlyMap<string, FundColor>>();

/**
 * Each fund's color by ISIN, for every card, chart and screen (portfolio-mobile-redesign.md, Color). The funds held now
 * share the set of colors made for that many funds, in the model's fund order. So the colors are always the best ones for
 * the funds held, and they change when a fund is bought or sold, never with a value, a sort, a filter or a month: the
 * model's order is the one funds were first recorded in. The share bar has the same order, and each set is arranged so
 * that neighbors differ clearly. With more held funds than colors, the first colors are used again. A sold fund is gray
 * (`soldShades`), in the order of the last sales, and funds sold on one statement count in the model's order.
 *
 * Nothing is stored, so every screen and device agrees.
 */
export function fundColors(funds: readonly FundHistory[]): ReadonlyMap<string, FundColor> {
  const known = remembered.get(funds);
  if (known !== undefined) return known;
  const colors = readColors(funds);
  remembered.set(funds, colors);
  return colors;
}
