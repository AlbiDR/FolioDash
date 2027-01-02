import type { EuroCents } from "../../../../../../core/values/money";
import type { OverviewMonth } from "../overview-model";

/** One fund's own change in a month. */
export interface FundMove {
  readonly isin: string;
  readonly cents: EuroCents;
  readonly ratio: number | null;
}

/** The larger first, up or down; one without a figure comes last, and equals keep their order. */
export function bySize(left: number | null, right: number | null): number {
  if (left === null || right === null) return Number(left === null) - Number(right === null);
  return Math.abs(right) - Math.abs(left);
}

/**
 * The fund that moved the portfolio most in a month, by its amount, and the fund that moved most itself, by its percentage,
 * up or down. Null where no fund moved. They are often two funds: a small holding can move far and matter little.
 */
export function largestMoves(month: Pick<OverviewMonth, "funds">): {
  readonly amount: FundMove | null;
  readonly percentage: FundMove | null;
} {
  const moved = month.funds.flatMap(({ isin, monthlyGain, monthlyGainPercent }) =>
    monthlyGain === null || monthlyGain === 0 ? [] : [{ isin, cents: monthlyGain, ratio: monthlyGainPercent }],
  );
  const [amount = null] = moved.toSorted((left, right) => bySize(left.cents, right.cents));
  const [percentage = null] = moved
    .filter(({ ratio }) => ratio !== null && ratio !== 0)
    .toSorted((left, right) => bySize(left.ratio, right.ratio));
  return { amount, percentage };
}
