import type { JSX } from "preact";
import type { ReportFigure, ReportRow } from "../model/reports/report-list";
import { RANKED_FIGURES, type RowMarks, rankedFigures, rowMarks } from "../model/row-marks";

const NO_MARKS: RowMarks = { best: new Set(), worst: new Set() };

/** The marks of one gain over the months of one year, or over all months in one list, its amounts and its percentages ranked apart. */
export interface FigureMarks {
  readonly amount: RowMarks;
  readonly percent: RowMarks;
}

/**
 * The best and lowest months of one gain (row-marks.ts). A gain that is not ranked marks nothing. While amounts are hidden
 * the amounts mark nothing either: a mark would say which hidden amount is the largest. Computed in the same render as the
 * amounts, so it changes with the privacy choice at once.
 */
export function figureMarks(rows: readonly ReportRow[], figure: ReportFigure, amountsHidden: boolean): FigureMarks {
  if (!RANKED_FIGURES.includes(figure)) return { amount: NO_MARKS, percent: NO_MARKS };
  const running = rows.at(-1)?.open === true;
  const of = (part: "cents" | "ratio"): (number | null)[] => rows.map(({ gains }) => gains[figure][part]);
  return {
    amount: amountsHidden ? NO_MARKS : rowMarks(rankedFigures(of("cents"), "amount", running)),
    percent: rowMarks(rankedFigures(of("ratio"), "percent", running)),
  };
}

/**
 * One figure of the list with its mark, when it is the best or the lowest of its kind: filled or outlined, so the two
 * differ without color, and written out for assistive technology. The mark takes no room, so nothing stands elsewhere
 * because of it. After BeautifulUI's ValuePill (MIT, Copyright (c) 2026 Shane Levine; astryx-reference.md).
 */
export function Marked(props: {
  readonly marks: RowMarks;
  readonly position: number;
  readonly children: JSX.Element;
}): JSX.Element {
  const best = props.marks.best.has(props.position);
  const mark = best ? "best" : props.marks.worst.has(props.position) ? "lowest" : undefined;
  return (
    <span class="month-mark" data-mark={mark}>
      {props.children}
      {mark !== undefined && <span class="visually-hidden">{best ? " best month" : " lowest month"}</span>}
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
        the lowest, for Month on month gain and Year on year gain. Sorted by amount or by percentage, they mark the best
        and the lowest of all months.
      </p>
      <p>
        Amounts and percentages are ranked separately
        {props.latestInProgress ? "; the month in progress is not ranked." : "."} Amount marks appear only while amounts
        are shown.
      </p>
    </>
  );
}
