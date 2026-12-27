import type { IsoDate } from "../../../../../../core/values/iso-date";
import { type EuroCents, ZERO_CENTS } from "../../../../../../core/values/money";
import type { OverviewFund } from "../overview-model";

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
