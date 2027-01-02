import type { JSX } from "preact";
import type { MonthOrder } from "../model/reports/month-funds";
import type { ReportRow } from "../model/reports/report-list";
import { type RowMarks, rankedFigures, rowMarks } from "../model/row-marks";

/**
 * The best and the lowest month of the months listed together: those of one year, or all of them in a list by size. They
 * are ranked by their own month's gain, Month on month, so every list has one best and one lowest month: by percentage,
 * which money paid in does not enlarge, and by amount only in the list ordered by amount. That list waits until amounts
 * are shown, so a mark never says which hidden amount is the largest.
 */
export function monthMarks(rows: readonly ReportRow[], order: MonthOrder): RowMarks {
  const basis = order === "amount" ? "amount" : "percent";
  const figures = rows.map(({ gains }) => gains.month[basis === "amount" ? "cents" : "ratio"]);
  return rowMarks(rankedFigures(figures, basis, rows.at(-1)?.open === true));
}

/** Whether a month is the best or the lowest of its list. */
export function markOf(marks: RowMarks, position: number): MonthMark | undefined {
  return marks.best.has(position) ? "best" : marks.worst.has(position) ? "lowest" : undefined;
}

export type MonthMark = "best" | "lowest";

/**
 * The gain of a month, amount and percentage in one mark when it is the best or the lowest: filled or outlined, so the two
 * differ without color, and written out for assistive technology. The mark takes no room, so nothing stands elsewhere
 * because of it. After BeautifulUI's ValuePill (MIT, Copyright (c) 2026 Shane Levine; astryx-reference.md).
 */
export function Marked(props: { readonly mark: MonthMark | undefined; readonly children: JSX.Element }): JSX.Element {
  const { mark } = props;
  return (
    <span class="month-mark" data-mark={mark}>
      {props.children}
      {mark !== undefined && <span class="visually-hidden">{` ${mark} month`}</span>}
    </span>
  );
}

/**
 * What the marks of the list mean. The same words whether amounts are shown or hidden, and no figure, so it says nothing
 * about hidden amounts.
 */
export function MarksLegend(props: { readonly latestInProgress: boolean }): JSX.Element {
  return (
    <>
      <p class="marks-legend">
        <span class="month-mark" data-mark="best">
          Filled
        </span>{" "}
        marks the best month of each year and{" "}
        <span class="month-mark" data-mark="lowest">
          outlined
        </span>{" "}
        the lowest, by the percentage of Month on month gain. Sorted by amount or by percentage, they mark the best and
        the lowest of all months by that.
      </p>
      {props.latestInProgress && <p>The month in progress is not ranked.</p>}
    </>
  );
}
