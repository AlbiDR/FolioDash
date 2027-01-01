import type { IsoDate } from "../../../../../../core/values/iso-date";
import { type EuroCents, ZERO_CENTS } from "../../../../../../core/values/money";
import type { OverviewFund, OverviewMonth } from "../overview-model";

export interface HistoryRow {
  readonly date: IsoDate;
  readonly value: EuroCents | null;
  readonly netInvested: EuroCents | null;
}

/**
 * A fund's figures at one statement as a table lists them. At the statement that sold it out nothing is invested any
 * more, so net invested reads zero, as the chart draws it (`OverviewFund.plotted.shownNetInvested`).
 */
export function historyRow(fund: OverviewFund, date: IsoDate, index: number): HistoryRow {
  const recorded = fund.netInvested[index] ?? null;
  return {
    date,
    value: fund.values[index] ?? null,
    netInvested: recorded !== null && fund.actions?.[index] === "Close" ? ZERO_CENTS : recorded,
  };
}

/**
 * A fund's figures in one of the months, as the table of months lists them: in the month that sold it both read zero, as
 * at the sale's own statement, and after it, or before it was held, there is nothing to show.
 */
export function fundInMonth(
  months: readonly OverviewMonth[],
  position: number,
  isin: string,
): Pick<HistoryRow, "value" | "netInvested"> {
  const held = (at: number) => months[at]?.funds.find((fund) => fund.isin === isin);
  const fund = held(position);
  if (fund?.point == null) return { value: null, netInvested: null };
  if (fund.status !== "closed") return { value: fund.point.value, netInvested: fund.point.netInvested };
  return held(position - 1)?.status === "active"
    ? { value: ZERO_CENTS, netInvested: ZERO_CENTS }
    : { value: null, netInvested: null };
}
