import { utcMidnight } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { marketKind } from "../../../../presentation/charts/estimate/market-day";
import type { OverviewModel, OverviewMonth } from "../overview-model";

/** What a month's figures stand on, in the words of the charts: a statement, published prices or an estimate. */
export const monthKind = (month: Pick<OverviewMonth, "market">): string =>
  month.market === null ? "Statement" : marketKind(month.market);

/** What a line is worth on one month's last day, and what was invested by then. */
export interface MonthEndValue {
  readonly cents: EuroCents;
  readonly invested: EuroCents;
  readonly priced: number;
  readonly held: number;
}

/**
 * The values the months are measured on that no statement is of, by their time: the portfolio's, or one fund's. A chart
 * takes them as they are, so what it reads on such a day is to the cent what the month's gain is worked out from.
 */
export function monthEndValues(model: Pick<OverviewModel, "now">, isin?: string): ReadonlyMap<number, MonthEndValue> {
  const values = new Map<number, MonthEndValue>();
  for (const month of model.now?.months ?? []) {
    if (month.market === null) continue;
    const fund = month.funds.find((entry) => entry.isin === isin);
    const own =
      isin === undefined
        ? { cents: month.value, invested: month.invested }
        : fund?.point == null || fund.status === "closed"
          ? null
          : { cents: fund.point.value, invested: fund.point.netInvested };
    if (own !== null) values.set(utcMidnight(month.date), { ...own, ...month.market });
  }
  return values;
}
