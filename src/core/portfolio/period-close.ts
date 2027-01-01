import type { IsoDate } from "../values/iso-date";
import { reportingMonths } from "../statements/statement-labels";
import type { LedgerState } from "./ledger";
import { type StatementMetrics, portfolioReturn, reportFrame, reportPoints, reportRow } from "./metrics";

/**
 * Month rows and year totals under reporting policy
 * "observed-cash-v1" (FD-033; see `metrics.ts`). One row per reporting month with a
 * statement, closed by its last entry, compared with the previous month's close. With a
 * history from `month-ends.ts` that entry is the month's last day (FD-046).
 * Each row's own statements are the ones after the previous close, up to its own.
 * Pure and deterministic.
 */
export function computePeriodCloseMetrics(state: LedgerState, months?: readonly number[]): StatementMetrics[] {
  const frame = reportFrame(state, months);
  const rows: StatementMetrics[] = [];
  let previousClose: number | undefined;
  for (const close of frame.closeOf.values()) {
    rows.push(reportRow(frame, close, previousClose));
    previousClose = close;
  }
  return rows;
}

/** One calendar year's total return, for the Monthly returns grid. */
export interface YearTotal {
  readonly year: number;
  /** The year's estimated return, compounded as Year to date is; null when no step in the year can be measured. */
  readonly percent: number | null;
  /** The first month, 1 to 12, with a month-on-month return in this year, which names a partial year; null when none. */
  readonly firstMonth: number | null;
  /** True for the history's first year, measured from the first statement because no December close comes before it. */
  readonly partial: boolean;
  /** The close the total is measured to: the year's last close, or the latest statement in the current year. */
  readonly to: IsoDate;
}

/**
 * Each calendar year's total return, newest last, from figures this policy already gives (observed-cash-v1). A year is
 * the reporting year of its closes. Its total is `yearToDatePercent` of its last close, so the current year's total is
 * exactly the Year to date figure, unfinished month included, and a past year's is measured from the previous
 * December's close. The first year has no December close before it, so its total is the chained return from the first
 * statement to its last close. Month cells are never compounded again, so a missing month cannot make a total disagree
 * with Year to date. Pure and deterministic. A caller that already has this
 * state's month rows passes them, so they are not computed twice.
 */
export function computeYearTotals(
  state: LedgerState,
  rows = computePeriodCloseMetrics(state),
  months: readonly number[] = reportingMonths(state.snapshots.map((snapshot) => snapshot.date)),
): YearTotal[] {
  const dates = state.snapshots.map((snapshot) => snapshot.date);
  const points = reportPoints(state);
  const byYear = new Map<number, { readonly month: number; readonly row: StatementMetrics }[]>();
  for (const row of rows) {
    const month = months[dates.indexOf(row.date)];
    if (month === undefined) continue;
    const year = Math.floor(month / 12);
    byYear.set(year, [...(byYear.get(year) ?? []), { month, row }]);
  }
  const first = Math.min(...byYear.keys());
  return [...byYear].map(([year, entries]) => {
    const last = entries[entries.length - 1];
    if (last === undefined) throw new Error("A reporting year has no close.");
    const partial = year === first;
    const withReturn = entries.find((entry) => entry.row.monthlyGainPercent !== null);
    return {
      year,
      percent: partial ? portfolioReturn(points, 0, dates.indexOf(last.row.date)) : last.row.yearToDatePercent,
      firstMonth: withReturn === undefined ? null : (withReturn.month % 12) + 1,
      partial,
      to: last.row.date,
    };
  });
}
