import { fundColourSlots } from "./fund-colours";
import type { OverviewFund } from "./overview-model";

/** One fund's stretch of the Holdings share bar. */
export interface ShareSegment {
  readonly isin: string;
  readonly name: string;
  /** Share of the funds still held, 0 to 1. */
  readonly share: number;
  /** The fund's colour slot, 1 to 15 (fund-colours.ts). */
  readonly slot: number;
}

/**
 * The share bar's segments: the funds still held that have a share, in Holdings' default order and each in its own
 * colour, so the bar reads left to right like the list. A closed fund holds nothing and has no segment. The shares come
 * from core metrics, so those of the funds left sum to one.
 */
export function shareSegments(funds: readonly OverviewFund[]): ShareSegment[] {
  const slots = fundColourSlots(funds);
  return funds.flatMap((fund) =>
    fund.status === "closed" || fund.latest === null || fund.latest.value <= 0 || fund.latest.share === null
      ? []
      : [{ isin: fund.isin, name: fund.name, share: fund.latest.share, slot: slots.get(fund.isin) ?? 1 }],
  );
}
