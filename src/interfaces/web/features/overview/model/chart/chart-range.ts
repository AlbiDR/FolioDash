import { type IsoDate, monthSerial, monthStart } from "../../../../../../core/values/iso-date";

export type ChartRange = "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "All";

/** A period by its whole name, and the short one its button shows where seven whole ones have no room. */
interface RangeOption {
  readonly id: ChartRange;
  readonly label: string;
  readonly short?: string;
}

const ALL_RANGES: readonly RangeOption[] = [
  { id: "1M", label: "1 month", short: "1M" },
  { id: "3M", label: "3 months", short: "3M" },
  { id: "6M", label: "6 months", short: "6M" },
  // Written as the short name of the Year to date gain; the id is what a device has saved as the last choice.
  { id: "YTD", label: "Year to date", short: "YtD" },
  { id: "1Y", label: "1 year", short: "1Y" },
  { id: "3Y", label: "3 years", short: "3Y" },
  { id: "All", label: "All" },
];

/** Every range id, so a remembered choice can be checked against the current set. */
export const CHART_RANGE_IDS: readonly ChartRange[] = ALL_RANGES.map((option) => option.id);

const MONTHS: Readonly<Record<ChartRange, number | null>> = {
  "1M": 1,
  "3M": 3,
  "6M": 6,
  YTD: null,
  "1Y": 12,
  "3Y": 36,
  All: null,
};

function ytdStart(dates: readonly IsoDate[]): number {
  const latest = dates[dates.length - 1];
  if (latest === undefined) return 0;
  const januaryOfLatestYear = monthSerial(latest) - (monthSerial(latest) % 12);
  const index = dates.findIndex((date) => monthSerial(date) >= januaryOfLatestYear);
  return index < 0 ? 0 : index;
}

/**
 * The ranges the history can actually fill. A fixed range is offered only when the
 * history spans at least that many calendar months; YTD only when it would show at
 * least two statements and differ from All. All is always offered.
 */
export function availableRanges(dates: readonly IsoDate[]): readonly RangeOption[] {
  const first = dates[0];
  const latest = dates[dates.length - 1];
  const span = first === undefined || latest === undefined ? 0 : monthSerial(latest) - monthSerial(first);
  return ALL_RANGES.filter(({ id }) => {
    if (id === "All") return true;
    if (id === "YTD") {
      const start = ytdStart(dates);
      return start > 0 && dates.length - start >= 2;
    }
    return span >= (MONTHS[id] ?? 0);
  });
}

/** The chosen range if the history still supports it, otherwise All. */
export function resolveRange(range: ChartRange, dates: readonly IsoDate[]): ChartRange {
  return availableRanges(dates).some((option) => option.id === range) ? range : "All";
}

/**
 * The first calendar day the range covers, or null when it has no start (All). It follows the range itself, not
 * the statements inside it, so an observation between the range's start and its first statement is still shown.
 */
export function rangeFromDate(dates: readonly IsoDate[], range: ChartRange): IsoDate | null {
  const latest = dates[dates.length - 1];
  if (latest === undefined || range === "All") return null;
  const serial =
    range === "YTD" ? monthSerial(latest) - (monthSerial(latest) % 12) : monthSerial(latest) - (MONTHS[range] ?? 0);
  return monthStart(serial);
}

/**
 * Index of the first statement inside the range, counted back in calendar months
 * from the latest statement. The range only decides what a chart shows; it never
 * changes a figure.
 */
export function rangeStart(dates: readonly IsoDate[], range: ChartRange): number {
  if (range === "YTD") return ytdStart(dates);
  const months = MONTHS[range];
  const latest = dates[dates.length - 1];
  if (months === null || latest === undefined) return 0;
  const from = monthSerial(latest) - months;
  const index = dates.findIndex((date) => monthSerial(date) >= from);
  return index < 0 ? 0 : index;
}
