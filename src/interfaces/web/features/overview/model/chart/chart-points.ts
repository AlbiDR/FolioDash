import { type IsoDate, formatMonthYear, monthSerial, toIsoDate } from "../../../../../../core/values/iso-date";
import type { ChartRange } from "./chart-range";

/** How many statements one chart point stands for: one each, a week's last, or a month's last. */
export type Granularity = "day" | "week" | "month";

export const GRANULARITIES: readonly {
  readonly id: Granularity;
  readonly label: string;
  readonly adjective: string;
}[] = [
  { id: "day", label: "Day", adjective: "daily" },
  { id: "week", label: "Week", adjective: "weekly" },
  { id: "month", label: "Month", adjective: "monthly" },
];

/** Each range's own step: weekly up to a year, monthly beyond it, so a point stays readable at any length. */
export function autoGranularity(range: ChartRange): Granularity {
  return range === "3Y" || range === "All" ? "month" : "week";
}

/** True when some calendar month holds two or more statements, the only case where the step is a choice. */
export function hasSeveralPerMonth(dates: readonly IsoDate[]): boolean {
  return dates.some((date, index) => index > 0 && monthSerial(date) === monthSerial(dates[index - 1] ?? date));
}

/** The Monday that starts the week of a date, as days since 1970-01-01. */
function weekOf(date: IsoDate): number {
  const days = Math.floor(
    Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))) / 86_400_000,
  );
  // 1970-01-01 was a Thursday, so shifting by three days makes Monday the first day of every week.
  return Math.floor((days + 3) / 7);
}

function bucketOf(date: IsoDate, granularity: Granularity): number {
  if (granularity === "month") return monthSerial(date);
  if (granularity === "week") return weekOf(date);
  return Number(date.replaceAll("-", ""));
}

/**
 * The statements that stand for each chart point from `from` on: the last statement of every day, week or
 * month. A bucket takes its closing value, so a point is always an exact statement value and no line is invented.
 * Dates must be in increasing order.
 */
export function pointIndexes(dates: readonly IsoDate[], from: number, granularity: Granularity): readonly number[] {
  const indexes: number[] = [];
  let current: number | null = null;
  for (let index = from; index < dates.length; index++) {
    const date = dates[index];
    if (date === undefined) continue;
    const bucket = bucketOf(date, granularity);
    if (bucket === current) indexes[indexes.length - 1] = index;
    else indexes.push(index);
    current = bucket;
  }
  return indexes;
}

/** What one stepped point stands for: the statements it replaces, and the range of values they held. */
export interface PointBucket {
  /** The statement whose value the point shows, the last of the bucket. */
  readonly index: number;
  /** Which week or month, such as `Week of 3 Mar` or `March 2026`. */
  readonly label: string;
  readonly count: number;
  readonly low: number;
  readonly high: number;
  readonly close: number;
}

/** The Monday that starts the week of a date. */
function mondayOf(date: IsoDate): IsoDate {
  const moment = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10))));
  moment.setUTCDate(moment.getUTCDate() - ((moment.getUTCDay() + 6) % 7));
  const monday = toIsoDate(moment.getUTCFullYear(), moment.getUTCMonth() + 1, moment.getUTCDate());
  if (monday === null) throw new Error("A week has no Monday.");
  return monday;
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Describes each stepped point from `from` on: how many statements it stands for and the lowest, highest and closing
 * values among them. Uses the same grouping as `pointIndexes`. A statement with no value is left out of the range.
 */
export function pointBuckets(
  dates: readonly IsoDate[],
  values: readonly (number | null)[],
  from: number,
  granularity: Granularity,
): readonly PointBucket[] {
  let begin = from;
  return pointIndexes(dates, from, granularity).flatMap((close) => {
    const start = begin;
    begin = close + 1;
    const last = dates[close];
    const closing = values[close];
    const members = values.slice(start, close + 1).filter((value): value is number => value !== null);
    if (last === undefined || closing === null || closing === undefined || members.length === 0) return [];
    const monday = mondayOf(last);
    const label =
      granularity === "month"
        ? formatMonthYear(last)
        : granularity === "week"
          ? `Week of ${String(Number(monday.slice(8, 10)))} ${SHORT_MONTHS[Number(monday.slice(5, 7)) - 1] ?? ""}`
          : last;
    return [
      {
        index: close,
        label,
        count: close - start + 1,
        low: Math.min(...members),
        high: Math.max(...members),
        close: closing,
      },
    ];
  });
}

/**
 * The time a page key moves to from `time`: a week at the daily step, a month at the weekly step and a year at the
 * monthly step. `direction` is 1 for PageUp, toward later dates, and -1 for PageDown. The caller snaps it to a point.
 */
export function pageTarget(time: number, direction: 1 | -1, granularity: Granularity): number {
  const moment = new Date(time);
  if (granularity === "day") return time + direction * 7 * 86_400_000;
  const months = granularity === "week" ? 1 : 12;
  const year = moment.getUTCFullYear();
  const month = moment.getUTCMonth() + direction * months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(moment.getUTCDate(), lastDay));
}
