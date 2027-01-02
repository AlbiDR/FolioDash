import { formatMonthYear, type IsoDate } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { MONTH_SO_FAR } from "../../../../presentation/figures/gain-names";
import type { OverviewModel } from "../overview-model";

/** How many funds the By fund rows name before the rest are summed into one row. */
export const FUND_ROWS_SHOWN = 5;

/** The shortest a bar may be, as a share of its half, so a tiny move is still seen. */
const MIN_STUB = 0.06;

/** One row under "By fund": a fund's change in the month, or the sum of the funds that did not fit. */
export interface MonthChangeRow {
  /** The fund it opens; null for the summed "n others" row, which opens the report. */
  readonly isin: string | null;
  readonly name: string;
  readonly gain: EuroCents;
  /** Null for the summed row, and for a fund that was not held throughout the month. */
  readonly percent: number | null;
  /** The bar's length as a share of its half, from MIN_STUB up to 1 for the largest move shown. */
  readonly size: number;
}

/** What the Month on month gain card says about one month: the header's figures and its funds. */
export interface MonthChange {
  /** The day the month's figures stand on, the key of its bar: its closing statement, or the newest price. */
  readonly key: IsoDate;
  /** The month itself, whose report the card opens. */
  readonly period: IsoDate;
  /** "Month so far" while the latest month has no closing statement, otherwise the month's name. */
  readonly label: string;
  readonly gain: EuroCents | null;
  readonly percent: number | null;
  /** Largest move first. Empty when the funds do not add up to the month's change, so no false breakdown is shown. */
  readonly rows: readonly MonthChangeRow[];
}

/**
 * The card's month: `key` is a bar's date, or null for the latest month that has a change. The rows come from the same
 * month row as the bars and the total, and are shown only while they add up to that total exactly.
 */
export function monthChange(model: OverviewModel, key: IsoDate | null): MonthChange | null {
  const months = model.now?.months ?? [];
  const latest = months.findLast((month) => month.monthlyGain !== null);
  const month = key === null ? latest : months.find((candidate) => candidate.date === key);
  if (month === undefined) return null;
  const isLast = month === months.at(-1);
  const names = new Map(model.funds.map((fund) => [fund.isin, fund.name]));
  const moved = month.funds.flatMap((fund) =>
    fund.monthlyGain === null
      ? []
      : [
          {
            isin: fund.isin,
            name: names.get(fund.isin) ?? fund.isin,
            gain: fund.monthlyGain,
            percent: fund.monthlyGainPercent,
          },
        ],
  );
  const sum = moved.reduce((total, fund) => total + fund.gain, 0);
  const adds = month.monthlyGain !== null && moved.length > 0 && sum === month.monthlyGain;
  const ordered = adds ? moved.toSorted((a, b) => Math.abs(b.gain) - Math.abs(a.gain)) : [];
  const shown = ordered.slice(0, FUND_ROWS_SHOWN);
  const rest = ordered.slice(FUND_ROWS_SHOWN);
  const lines = [
    ...shown,
    ...(rest.length === 0
      ? []
      : [
          {
            isin: null,
            name: `${String(rest.length)} others`,
            gain: rest.reduce((total, fund) => total + fund.gain, 0) as EuroCents,
            percent: null,
          },
        ]),
  ];
  const largest = Math.max(0, ...lines.map((line) => Math.abs(line.gain)));
  return {
    key: month.date,
    period: month.period,
    label: isLast && model.now?.headline.inProgress === true ? MONTH_SO_FAR : formatMonthYear(month.period),
    gain: month.monthlyGain,
    percent: month.monthlyGainPercent,
    rows: lines.map((line) => ({
      ...line,
      size: largest === 0 ? MIN_STUB : Math.max(MIN_STUB, Math.abs(line.gain) / largest),
    })),
  };
}
