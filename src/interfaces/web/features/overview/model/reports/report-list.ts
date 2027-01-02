import type { ValueChange } from "../../../../../../core/portfolio/value-change";
import type { EuroCents } from "../../../../../../core/values/money";
import type { OverviewModel, OverviewMonth } from "../overview-model";
import { bySize, largestMoves } from "./largest-moves";
import type { MonthOrder } from "./month-funds";

/** The gains a month of the list states, each as an amount and a percentage. */
export const REPORT_FIGURES = ["month", "yearToDate", "year", "total"] as const;
export type ReportFigure = (typeof REPORT_FIGURES)[number];

export interface Gain {
  readonly cents: EuroCents | null;
  readonly ratio: number | null;
}

/** One month of the list, of the whole portfolio or of one fund. */
export interface ReportRow {
  readonly month: OverviewMonth;
  readonly value: EuroCents;
  readonly gains: Readonly<Record<ReportFigure, Gain>>;
  /** The own money since the year began, and how far the value moved by it and the year to date gain together. */
  readonly yearToDate: ValueChange | null;
  /** The month is still running. */
  readonly open: boolean;
}

/** The months oldest first, of all funds or of one. A month in which the fund was not held is left out. Nothing is calculated here. */
export function reportRows(model: Pick<OverviewModel, "now">, isin?: string): readonly ReportRow[] {
  const months = model.now?.months ?? [];
  const running = model.now?.headline.inProgress === true ? months.at(-1) : undefined;
  return months.flatMap((month): ReportRow[] => {
    const open = month === running;
    if (isin === undefined)
      return [
        {
          month,
          open,
          value: month.value,
          yearToDate: month.yearToDateChange,
          gains: {
            month: {
              cents: month.monthlyGain,
              ratio: month.monthlyGainPercent,
            },
            yearToDate: {
              cents: month.yearToDateGain,
              ratio: month.yearToDatePercent,
            },
            year: {
              cents: month.yearOverYearGain,
              ratio: month.yearOverYearPercent,
            },
            total: { cents: month.gain, ratio: month.gainPercent },
          },
        },
      ];
    const own = month.funds.find((fund) => fund.isin === isin);
    if (own?.point == null || own.status === "closed") return [];
    return [
      {
        month,
        open,
        value: own.point.value,
        yearToDate: own.yearToDateChange,
        gains: {
          month: { cents: own.monthlyGain, ratio: own.monthlyGainPercent },
          yearToDate: { cents: own.yearToDateGain, ratio: own.yearToDatePercent },
          year: { cents: own.yearOverYearGain, ratio: own.yearOverYearPercent },
          total: { cents: own.point.gain, ratio: own.point.gainPercent },
        },
      },
    ];
  });
}

/**
 * The months by the size of what moved in them, the largest first: by the fund that moved most, or by the one fund shown.
 * A month without such a figure comes last, and of two equal ones the newer comes first.
 */
export function rowsBySize(
  rows: readonly ReportRow[],
  order: Exclude<MonthOrder, "">,
  isin?: string,
): readonly ReportRow[] {
  const sizeOf = ({ month, gains }: ReportRow): number | null => {
    if (isin !== undefined) return order === "amount" ? gains.month.cents : gains.month.ratio;
    const moves = largestMoves(month);
    return (order === "amount" ? moves.amount?.cents : moves.percentage?.ratio) ?? null;
  };
  return rows.toReversed().toSorted((left, right) => bySize(sizeOf(left), sizeOf(right)));
}

/** One calendar year of the list, its months newest first. */
export interface ReportYear {
  readonly year: string;
  readonly rows: readonly ReportRow[];
  /** What the portfolio, or the one fund, gained in the year, as its last month states it; null where that month cannot. */
  readonly result: Gain | null;
  /** The year is not over, or its last month is not known yet. */
  readonly running: boolean;
  /** The first month known, when the year does not begin in January. */
  readonly since: OverviewMonth | null;
  /** The last month of a fund that was sold in the year, which its result ends with. */
  readonly until: OverviewMonth | null;
  /** The person's own money in the year, and how far the value moved by it and the result together; null without a result. */
  readonly change: ValueChange | null;
}

/** `newest` is the newest month of the portfolio: a fund whose own last month is an earlier one is not held any more. */
export function reportYears(
  rows: readonly ReportRow[],
  newest: string | undefined = rows.at(-1)?.month.period,
): readonly ReportYear[] {
  const years = new Map<string, ReportRow[]>();
  for (const row of rows.toReversed()) {
    const year = row.month.period.slice(0, 4);
    years.set(year, [...(years.get(year) ?? []), row]);
  }
  return [...years].map(([year, own]) => {
    const [last, first] = [own[0], own.at(-1)];
    const result = last?.gains.yearToDate;
    const early = last?.month.period.slice(5, 7) !== "12";
    const sold = early && last !== undefined && newest !== undefined && last.month.period < newest;
    return {
      year,
      rows: own,
      result: result === undefined || result.cents === null ? null : result,
      running: last?.open === true || (early && !sold),
      since: first === undefined || first.month.period.slice(5, 7) === "01" ? null : first.month,
      until: sold ? last.month : null,
      change: last?.yearToDate ?? null,
    };
  });
}
