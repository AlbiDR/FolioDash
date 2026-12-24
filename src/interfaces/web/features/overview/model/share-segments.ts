import type { FundColor } from "../../../presentation/fund-color";
import { fundColors } from "./fund-colors";
import type { OverviewFund } from "./overview-model";

/** One fund's stretch of the Holdings share bar. */
export interface ShareSegment {
  readonly isin: string;
  readonly name: string;
  /** Share of the funds still held, 0 to 1. */
  readonly share: number;
  /** The fund's color (fund-colors.ts). */
  readonly color: FundColor | undefined;
}

/**
 * The share bar's segments: the funds still held that have a share, in Holdings' default order and each in its own
 * color, so the bar reads left to right like the list. A closed fund holds nothing and has no segment. The shares come
 * from core metrics, so those of the funds left sum to one.
 */
export function shareSegments(funds: readonly OverviewFund[]): ShareSegment[] {
  const colors = fundColors(funds);
  return funds.flatMap((fund) =>
    fund.status === "closed" || fund.latest === null || fund.latest.value <= 0 || fund.latest.share === null
      ? []
      : [{ isin: fund.isin, name: fund.name, share: fund.latest.share, color: colors.get(fund.isin) }],
  );
}
