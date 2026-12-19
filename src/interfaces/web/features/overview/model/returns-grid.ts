import { SHORT_MONTH_NAMES } from "../../../../../core/values/iso-date";
import type { YearTotal } from "../../../../../core/portfolio/period-close";

/** Where the colour steps begin: a move under the first is the palest step, over the last the strongest. */
export const RETURN_THRESHOLDS = [0.005, 0.015, 0.03] as const;

export type ReturnBand = 1 | 2 | 3 | 4;

/** One month of a year block: its name, its return, and how strongly it is coloured. */
export interface ReturnsCell {
  /** January is 1. */
  readonly month: number;
  /** The month's short name, or "<Mon> so far" for the month still in progress. */
  readonly name: string;
  /** The month-on-month change; null before the first statement, or with no close before it. */
  readonly percent: number | null;
  /** Four steps by the size of the move, null with no return or none at all. */
  readonly band: ReturnBand | null;
  readonly pending: boolean;
}

/** One calendar year: a heading with its total, and January to June then July to December, the empty half left out. */
export interface ReturnsYear {
  readonly year: number;
  /** "Year to date", "<year> from <Mon>" for a first year that began part-way, otherwise the year. */
  readonly heading: string;
  /** The year's compounded return from core, never summed from the cells; null when it cannot be measured. */
  readonly total: number | null;
  readonly halves: readonly (readonly ReturnsCell[])[];
}

/** The step a return is coloured in, from the size of the move alone, so a gain and a loss of one size match. */
export function returnBand(percent: number): ReturnBand {
  const size = Math.abs(percent);
  const [low, middle, high] = RETURN_THRESHOLDS;
  return size < low ? 1 : size < middle ? 2 : size < high ? 3 : 4;
}

/**
 * Lays the model's month-on-month changes out as year blocks, newest first, from the calendar year and month each
 * statement reports (the rule that names it). It places figures the model already holds and takes each year's total
 * from core; it adds, averages and compounds nothing. A year, or a half-year, with no return is left out.
 */
export function returnsYears(input: {
  /** Each statement's reporting month as a month serial, from core `reportingMonths`. */
  readonly reportingMonths: readonly number[];
  readonly changes: readonly (number | null)[];
  readonly totals: readonly YearTotal[];
  /** The serial of the month still in progress, or null when none is. */
  readonly pending: number | null;
  /** The calendar year today falls in, which is named "Year to date"; null when unknown. */
  readonly currentYear: number | null;
}): ReturnsYear[] {
  const placed = new Map<number, (number | null)[]>();
  input.reportingMonths.forEach((serial, index) => {
    const year = Math.floor(serial / 12);
    const row = placed.get(year) ?? Array.from({ length: 12 }, () => null);
    row[serial % 12] = input.changes[index] ?? null;
    placed.set(year, row);
  });
  const years: ReturnsYear[] = [];
  for (const [year, values] of placed) {
    const cells: ReturnsCell[] = values.map((percent, index) => {
      const pending = input.pending === year * 12 + index;
      const name = SHORT_MONTH_NAMES[index] ?? "";
      return {
        month: index + 1,
        name: pending ? `${name} so far` : name,
        percent,
        band: percent === null || percent === 0 ? null : returnBand(percent),
        pending,
      };
    });
    const halves = [cells.slice(0, 6), cells.slice(6)].filter((half) => half.some((cell) => cell.percent !== null));
    if (halves.length === 0) continue;
    const total = input.totals.find((entry) => entry.year === year);
    const first = total?.partial === true && total.firstMonth !== null ? SHORT_MONTH_NAMES[total.firstMonth - 1] : null;
    years.push({
      year,
      heading:
        year === input.currentYear
          ? "Year to date"
          : first === null
            ? String(year)
            : `${String(year)} from ${first ?? ""}`,
      total: total?.percent ?? null,
      halves,
    });
  }
  return years.sort((a, b) => b.year - a.year);
}
