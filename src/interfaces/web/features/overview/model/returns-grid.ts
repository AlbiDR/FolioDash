export interface ReturnsRow {
  readonly year: number;
  /** January to December; null where no statement names that month or it has no month-on-month change. */
  readonly cells: readonly (number | null)[];
}

export interface ReturnsGrid {
  readonly rows: readonly ReturnsRow[];
  /** The largest size of change in the grid, for scaling the tint. Zero when there is none. */
  readonly largest: number;
}

/**
 * Lays the model's month-on-month changes out by the calendar year and month each statement reports, the same rule
 * that names it. It only places figures the model already
 * holds; it adds, averages and compounds nothing. Years with no statements between the first and last still get a row.
 */
export function returnsGrid(
  /** Each statement's reporting month as a month serial, from core `reportingMonths`. */
  reportingMonths: readonly number[],
  changes: readonly (number | null)[],
): ReturnsGrid {
  const placed = new Map<number, (number | null)[]>();
  let first = Infinity;
  let last = -Infinity;
  reportingMonths.forEach((serial, index) => {
    const year = Math.floor(serial / 12);
    const month = (serial % 12) + 1;
    first = Math.min(first, year);
    last = Math.max(last, year);
    const row = placed.get(year) ?? Array.from({ length: 12 }, () => null);
    row[month - 1] = changes[index] ?? null;
    placed.set(year, row);
  });
  if (first === Infinity) return { rows: [], largest: 0 };
  const rows: ReturnsRow[] = [];
  for (let year = first; year <= last; year++)
    rows.push({ year, cells: placed.get(year) ?? Array.from({ length: 12 }, () => null) });
  const largest = Math.max(0, ...rows.flatMap((row) => row.cells.map((cell) => (cell === null ? 0 : Math.abs(cell)))));
  return { rows, largest };
}
