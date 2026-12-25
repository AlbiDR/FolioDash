import type { FundColor } from "../../../presentation/fund-color";
import type { OverviewFund } from "./overview-model";

/**
 * How many colors held funds can have: the `--fund-1` to `--fund-40` tokens. The order goes on for any number
 * (scripts/lib/fund-palette.ts), so more are this number and `npm run docs:fund-colors`; none of the earlier ones changes.
 */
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

/** The first color used by the fewest held funds, which is the first free one while there is one. */
function firstFree(used: readonly number[]): number {
  return used.indexOf(Math.min(...used));
}

function readHistory(funds: readonly FundHistory[]): ReadonlyMap<string, FundColor> {
  const statements = Math.max(1, ...funds.map((fund) => fund.actions?.length ?? 0));
  /** How many held funds have each color now. */
  const used = Array.from({ length: FUND_COLOR_SLOTS }, () => 0);
  /** The color each fund has, or had when it was last held. */
  const colors = new Map<string, number>();
  const held = new Set<string>();
  /** Sold funds, in the order of their last sale. */
  const sold = new Set<string>();
  const give = (isin: string, slot: number): void => {
    used[slot] = (used[slot] ?? 0) + 1;
    colors.set(isin, slot);
    held.add(isin);
    sold.delete(isin);
  };
  for (let statement = 0; statement < statements; statement++) {
    // One statement can record both a sale and a purchase: the sale comes first, so its color is free for the purchase.
    for (const { isin } of funds.filter((fund) => held.has(fund.isin) && !heldAt(fund, statement))) {
      const slot = colors.get(isin) ?? 0;
      used[slot] = (used[slot] ?? 0) - 1;
      held.delete(isin);
      sold.add(isin);
    }
    // A fund bought again claims its old color before any new fund takes the first free one.
    const bought = funds.filter((fund) => !held.has(fund.isin) && heldAt(fund, statement));
    for (const { isin } of bought) {
      const old = colors.get(isin);
      if (old !== undefined && used[old] === 0) give(isin, old);
    }
    for (const { isin } of bought) if (!held.has(isin)) give(isin, firstFree(used));
  }
  // Closed today with no sale in the recorded actions: gray too, after the others.
  for (const fund of funds) if (!held.has(fund.isin)) sold.add(fund.isin);
  const shades = soldShades(sold.size);
  return new Map<string, FundColor>([
    ...[...held].map((isin) => [isin, { kind: "held", slot: (colors.get(isin) ?? 0) + 1 }] as const),
    ...[...sold].map((isin, order) => [isin, { kind: "sold", shade: shades[order] ?? 0 }] as const),
  ]);
}

const remembered = new WeakMap<readonly FundHistory[], ReadonlyMap<string, FundColor>>();

/**
 * Each fund's color by ISIN, for every card, chart and screen (portfolio-mobile-redesign.md, Colour). Only a held fund
 * has a color: it takes the first free one at the statement it first appears on and keeps it while it is held. A sale
 * frees the color for the next fund, and a fund bought again gets its old color back when that is free, otherwise the
 * first free one. With more held funds than colors, the color used least is shared. A sold fund is gray (`soldShades`).
 *
 * It is worked out from the statement history alone, so nothing is stored and every screen agrees. Funds that appear on
 * one statement take their colors in the model's fund order, and funds sold on one statement count as sold in that order.
 */
export function fundColors(funds: readonly FundHistory[]): ReadonlyMap<string, FundColor> {
  const known = remembered.get(funds);
  if (known !== undefined) return known;
  const colors = readHistory(funds);
  remembered.set(funds, colors);
  return colors;
}
