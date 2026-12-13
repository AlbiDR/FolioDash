import type { OverviewFund } from "./overview-model";

/** How many fund colours exist: five hues in three tiers, the `--fund-1` to `--fund-15` tokens. */
export const FUND_COLOUR_SLOTS = 15;

/**
 * The colour slot, 1 to 15, for a fund at a zero-based position in Holdings' default order. Past the fifteenth fund
 * the slots repeat from 1, so a fund always has a colour; telling repeated colours apart is the chart's job.
 */
export function fundColourSlot(position: number): number {
  if (!Number.isInteger(position) || position < 0) throw new RangeError("A fund position is a whole number from 0.");
  return (position % FUND_COLOUR_SLOTS) + 1;
}

/**
 * Each fund's colour slot by ISIN, from Holdings' default order: held funds first in the model's order, then closed
 * funds. A user's chosen sort never changes a colour, so a fund keeps one colour on every card and screen.
 */
export function fundColourSlots(funds: readonly Pick<OverviewFund, "isin" | "status">[]): ReadonlyMap<string, number> {
  const ordered = [
    ...funds.filter((fund) => fund.status !== "closed"),
    ...funds.filter((fund) => fund.status === "closed"),
  ];
  return new Map(ordered.map((fund, position) => [fund.isin, fundColourSlot(position)]));
}

/** The CSS custom property that holds a slot's colour, for example `--fund-3`. */
export function fundColourToken(slot: number): string {
  if (!Number.isInteger(slot) || slot < 1 || slot > FUND_COLOUR_SLOTS)
    throw new RangeError("No such fund colour slot.");
  return `--fund-${String(slot)}`;
}
