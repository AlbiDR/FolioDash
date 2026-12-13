/** A row needs at least this many figures before best and worst mean anything: with two, each is both. */
export const MIN_MARKED_VALUES = 3;

export interface RowMarks {
  /** Positions holding the largest figure in the row. Equal figures are all marked. */
  readonly best: ReadonlySet<number>;
  /** Positions holding the smallest figure in the row. */
  readonly worst: ReadonlySet<number>;
}

const NONE: RowMarks = { best: new Set(), worst: new Set() };

/**
 * Which months are the best and worst in one row, higher being better. It only compares figures the matrix already
 * shows; nothing is added or averaged. A missing figure never wins, and a row with too few figures or all the same
 * figure marks nothing.
 */
export function rowMarks(values: readonly (number | null)[]): RowMarks {
  const present = values.flatMap((value, position) =>
    value !== null && Number.isFinite(value) ? [{ value, position }] : [],
  );
  if (present.length < MIN_MARKED_VALUES) return NONE;
  const high = Math.max(...present.map((entry) => entry.value));
  const low = Math.min(...present.map((entry) => entry.value));
  if (high === low) return NONE;
  return {
    best: new Set(present.filter((entry) => entry.value === high).map((entry) => entry.position)),
    worst: new Set(present.filter((entry) => entry.value === low).map((entry) => entry.position)),
  };
}

/**
 * A percentage as the screen shows it, in hundredths of a percent and rounded the same way, so two months that read
 * the same are compared as the same. Marking by the unrounded figure would single out one of two identical readings.
 */
export function displayedHundredths(ratio: number | null): number | null {
  if (ratio === null || !Number.isFinite(ratio)) return null;
  const hundredths = Math.round(Math.abs(ratio) * 10_000);
  return hundredths === 0 ? 0 : ratio < 0 ? -hundredths : hundredths;
}

/**
 * The portfolio rows whose months can be ranked against each other: each measures one period of the same length, so a
 * high figure means a good month. Running totals are left out on purpose: the portfolio value grows with every deposit,
 * growth from investment counts from the first statement (so its earliest months are always near zero), and growth
 * from the current year restarts every January. Each ranked row marks its euro and percentage lines independently,
 * so the two may name different months.
 */
export const RANKED_ROWS = [
  { amount: "monthlyGain", percent: "monthlyGainPercent" },
  { amount: "yearOverYearGain", percent: "yearOverYearPercent" },
] as const;

/** What one line is ranked by: euro amounts, or percentages. */
export type MarkBasis = "amount" | "percent";

/**
 * The figures one ranked line competes with, as the screen shows them: euro amounts in cents (shown to the cent) and
 * percentages in displayed hundredths. The month still in progress is set aside, since it has no closing statement
 * yet. Nothing is calculated here; a figure is only kept or set aside.
 */
export function rankedFigures(
  figures: readonly (number | null)[],
  basis: MarkBasis,
  latestInProgress: boolean,
): (number | null)[] {
  const last = figures.length - 1;
  return figures.map((figure, position) => {
    if (latestInProgress && position === last) return null;
    if (basis === "percent") return displayedHundredths(figure);
    return figure !== null && Number.isFinite(figure) ? figure : null;
  });
}
