import type { JSX } from "preact";
import type { OverviewMonth } from "../model/overview-model";
import { type MarkBasis, RANKED_ROWS, type RowMarks, rankedFigures, rowMarks } from "../model/row-marks";

const NO_MARKS: RowMarks = { best: new Set(), worst: new Set() };

type GrowthKey = "gain" | "monthlyGain" | "yearToDateGain" | "yearOverYearGain";
type GrowthPercentKey = "gainPercent" | "monthlyGainPercent" | "yearToDatePercent" | "yearOverYearPercent";

/**
 * The best and lowest months of one growth row, always shown, its euro and percentage lines ranked independently (row-marks.ts).
 * Rows that are not ranked mark nothing. While amounts are hidden the euro line marks nothing either: a mark would
 * say which hidden amount is largest. Computed in the same render as the amounts, so it changes with the privacy
 * choice at once.
 */
export function growthMarks(
  months: readonly OverviewMonth[],
  amountKey: GrowthKey,
  percentKey: GrowthPercentKey,
  options: { readonly amountsHidden: boolean; readonly latestInProgress: boolean },
): { readonly amount: RowMarks; readonly percent: RowMarks } {
  const ranked = RANKED_ROWS.some((row) => row.amount === amountKey && row.percent === percentKey);
  if (!ranked) return { amount: NO_MARKS, percent: NO_MARKS };
  const amounts = months.map((month) => (month[amountKey] === null ? null : Number(month[amountKey])));
  return {
    amount: options.amountsHidden ? NO_MARKS : rowMarks(rankedFigures(amounts, "amount", options.latestInProgress)),
    percent: rowMarks(
      rankedFigures(
        months.map((month) => month[percentKey]),
        "percent",
        options.latestInProgress,
      ),
    ),
  };
}

/** The cell class and the words for assistive technology of one marked cell; the highlight itself is CSS (tables.css). */
export function cellMark(
  marks: RowMarks,
  position: number,
  basis: MarkBasis,
): { readonly cls: string; readonly text: JSX.Element | null } {
  const best = marks.best.has(position);
  if (!best && !marks.worst.has(position)) return { cls: "", text: null };
  const by = basis === "amount" ? "by amount" : "by percentage";
  return {
    cls: best ? " matrix-best" : " matrix-worst",
    text: <span class="visually-hidden">{best ? ` Best ${by}` : ` Lowest ${by}`}</span>,
  };
}

/**
 * What the pills in the matrix mean, beside it. The same words whether amounts are shown or hidden, so the table never
 * moves with the privacy choice, and no figure, so it says nothing about hidden amounts.
 */
export function MarksLegend(props: { readonly latestInProgress: boolean }): JSX.Element {
  return (
    <p class="matrix-marks-legend">
      <span class="matrix-figure matrix-key-best">Filled</span> marks the best month,{" "}
      <span class="matrix-figure matrix-key-worst">outlined</span> the lowest, for growth from the previous month and
      the previous year. Amounts and percentages are ranked separately
      {props.latestInProgress ? "; the month in progress is not ranked." : "."} Amount marks appear only while amounts
      are shown.
    </p>
  );
}
