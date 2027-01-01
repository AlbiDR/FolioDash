import {
  addDays,
  daysInMonth,
  type IsoDate,
  monthSerial,
  monthStart,
  toIsoDate,
} from "../../../../../../core/values/iso-date";
import { reportingMonths } from "../../../../../../core/statements/statement-labels";
import type { StagedWords } from "../../../../shared/ui/words/length-stages";
import type { OverviewModel } from "../overview-model";

export type ChartRange = "1W" | "2W" | "1M" | "3M" | "6M" | "YTD" | "1Y" | "3Y" | "All";

/** A period by its whole name, then the short one its button shows where nine whole ones have no room. */
interface RangeOption {
  readonly id: ChartRange;
  readonly label: StagedWords;
  /** Drawn as a dot where the track is too narrow for every name. */
  readonly minor?: boolean;
  readonly days?: number;
  readonly months?: number;
}

const ALL_RANGES: readonly RangeOption[] = [
  { id: "1W", label: ["1 week", "1W"], days: 7 },
  { id: "2W", label: ["2 weeks", "2W"], days: 14, minor: true },
  { id: "1M", label: ["1 month", "1M"], months: 1 },
  { id: "3M", label: ["3 months", "3M"], months: 3 },
  { id: "6M", label: ["6 months", "6M"], months: 6, minor: true },
  // Written as the short name of the Year to date gain; the id is what a device has saved as the last choice.
  { id: "YTD", label: ["Year to date", "YtD"] },
  { id: "1Y", label: ["1 year", "1Y"], months: 12 },
  { id: "3Y", label: ["3 years", "3Y"], months: 36, minor: true },
  { id: "All", label: "All" },
];

/** Every range id, so a remembered choice can be checked against the current set. */
export const CHART_RANGE_IDS: readonly ChartRange[] = ALL_RANGES.map((option) => option.id);

const optionOf = (range: ChartRange): RangeOption | undefined => ALL_RANGES.find(({ id }) => id === range);

/** A range of days: every day is a point, and the value is seen from close up, because it hardly moves in so short a time. */
export const isWeeks = (range: ChartRange): boolean => optionOf(range)?.days !== undefined;

/** A range short enough that the days are what its time axis names. */
export const namesDays = (range: ChartRange): boolean => isWeeks(range) || range === "1M";

/** True when some calendar month holds two or more statements, the only case where the step is a choice. */
export function hasSeveralPerMonth(dates: readonly IsoDate[]): boolean {
  return dates.some((date, index) => index > 0 && monthSerial(date) === monthSerial(dates[index - 1] ?? date));
}

export interface RangeWindow {
  /** The first day the range covers; null when it has no start (All). */
  readonly from: IsoDate | null;
  /** Index of the first statement to read. With prices it can lie before `from`, because the prices go on from it. */
  readonly start: number;
}

const WHOLE: RangeWindow = { from: null, start: 0 };

/** The newest day with a value where published prices are drawn, or undefined where only statements are. */
export function pricedTo(model: Pick<OverviewModel, "dates" | "now" | "marketValue">): IsoDate | undefined {
  return model.marketValue === undefined ? undefined : (model.now?.date ?? model.dates.at(-1));
}

/** The same day so many months earlier, or that month's last day where it has no such day. */
function monthsBefore(date: IsoDate, months: number): IsoDate | null {
  const serial = monthSerial(date) - months;
  const year = Math.floor(serial / 12);
  const month = (serial % 12) + 1;
  return toIsoDate(year, month, Math.min(Number(date.slice(8)), daysInMonth(year, month)));
}

const firstFrom = (dates: readonly IsoDate[], from: IsoDate): number => {
  const index = dates.findIndex((date) => date >= from);
  return index < 0 ? dates.length : index;
};

/** The days after the last statement are drawn on from the stretch before it, so with prices that is always read as well. */
const leadingTo = (dates: readonly IsoDate[], start: number): number => Math.max(0, Math.min(start, dates.length - 2));

/** From 31 December, which the Year to date gain is measured from, or from the year's first statement. */
function yearWindow(dates: readonly IsoDate[], priced: IsoDate | undefined, end: IsoDate): RangeWindow {
  const last = monthSerial(end);
  const first = monthStart(last - (last % 12));
  const before = first === null ? null : addDays(first, -1);
  if (before === null) return WHOLE;
  const start = dates.findLastIndex((date) => date <= before);
  if (start < 0) return { from: first, start: 0 };
  return { from: before, start: priced === undefined ? start : leadingTo(dates, start) };
}

/**
 * The stretch of history a range shows. It only decides what a chart draws and never changes a figure.
 *
 * It ends at the newest value (`priced`, or the last statement) and starts the same day so many days or months earlier.
 * A history of one statement a month without prices is counted in months instead, because its closings fall a few days
 * apart: from the closing of October 2nd, one month back is the closing of September 1st.
 */
export function rangeWindow(dates: readonly IsoDate[], range: ChartRange, priced?: IsoDate): RangeWindow {
  const end = priced ?? dates.at(-1);
  if (end === undefined || range === "All") return WHOLE;
  if (range === "YTD") return yearWindow(dates, priced, end);
  const { days, months = 0 } = optionOf(range) ?? {};
  const from = days === undefined ? monthsBefore(end, months) : addDays(end, -days);
  if (from === null) return WHOLE;
  if (priced === undefined && days === undefined && !hasSeveralPerMonth(dates)) {
    const reported = reportingMonths(dates);
    const start = reported.findIndex((month) => month >= (reported.at(-1) ?? 0) - months);
    const opening = dates[start] ?? from;
    // Where that month has no closing the range still begins on its day, with what else was recorded since.
    return { from: opening < from ? opening : from, start };
  }
  const inside = firstFrom(dates, from);
  if (priced === undefined) return { from, start: inside === dates.length ? 0 : inside };
  return { from, start: leadingTo(dates, dates[inside] === from ? inside : inside - 1) };
}

/** Whether the history goes back far enough for the range and has at least two values in it. */
function fills(dates: readonly IsoDate[], option: RangeOption, priced: IsoDate | undefined): boolean {
  if (option.id === "All") return true;
  const first = dates[0];
  const { from } = rangeWindow(dates, option.id, priced);
  if (first === undefined || from === null) return false;
  const goesOn = priced !== undefined && priced > from;
  const year = option.id === "YTD";
  // 31 December has a value of its own once anything is known before it.
  const needed = year && first < from ? 1 : 2;
  if (!goesOn && dates.length - firstFrom(dates, from) < needed) return false;
  if (year) return first <= from;
  if (priced !== undefined || option.days !== undefined || hasSeveralPerMonth(dates)) return first <= from;
  const reported = reportingMonths(dates);
  return (reported.at(-1) ?? 0) - (reported[0] ?? 0) >= (option.months ?? 0);
}

/** The ranges the history can actually fill. All is always offered. */
export function availableRanges(
  dates: readonly IsoDate[],
  priced?: IsoDate,
): readonly Pick<RangeOption, "id" | "label" | "minor">[] {
  return ALL_RANGES.filter((option) => fills(dates, option, priced));
}

/** The chosen range if the history still supports it, otherwise All. */
export function resolveRange(range: ChartRange, dates: readonly IsoDate[], priced?: IsoDate): ChartRange {
  return availableRanges(dates, priced).some((option) => option.id === range) ? range : "All";
}
