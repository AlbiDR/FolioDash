import {
  DAY_MILLISECONDS,
  dayNumber,
  formatDayMonth,
  formatMonthYear,
  type IsoDate,
  mondayOf,
  monthSerial,
} from "../../../../../../core/values/iso-date";
import type { ChartRange } from "./chart-range";

/** How many statements one chart point stands for: one each, a week's last, or a month's last. */
export type Granularity = "day" | "week" | "month";

export const GRANULARITIES: readonly {
  readonly id: Granularity;
  readonly label: string;
  readonly adjective: string;
  /** The segment of the interval control, which reads as "one point per" and the period. */
  readonly choice: string;
}[] = [
  { id: "day", label: "Day", adjective: "daily", choice: "Daily" },
  { id: "week", label: "Week", adjective: "weekly", choice: "Weekly" },
  { id: "month", label: "Month", adjective: "monthly", choice: "Monthly" },
];

/**
 * Each range's own step, so a point stays readable at any length: daily for a month or a quarter (a weekly step would
 * leave a handful of points), weekly up to a year, monthly beyond it (owner, 2026-12-20).
 */
export function autoGranularity(range: ChartRange): Granularity {
  if (range === "1M" || range === "3M") return "day";
  return range === "3Y" || range === "All" ? "month" : "week";
}

/** True when some calendar month holds two or more statements, the only case where the step is a choice. */
export function hasSeveralPerMonth(dates: readonly IsoDate[]): boolean {
  return dates.some((date, index) => index > 0 && monthSerial(date) === monthSerial(dates[index - 1] ?? date));
}

/** The Monday that starts the week of a date, as days since 1970-01-01. */
function weekOf(date: IsoDate): number {
  const days = dayNumber(date);
  // 1970-01-01 was a Thursday, so shifting by three days makes Monday the first day of every week.
  return Math.floor((days + 3) / 7);
}

/** The day, week or month a date falls in, as a number that grows with time. */
export function bucketOf(date: IsoDate, granularity: Granularity): number {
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
    if (monday === null) throw new Error("A week has no Monday.");
    const label =
      granularity === "month"
        ? formatMonthYear(last)
        : granularity === "week"
          ? `Week of ${formatDayMonth(monday)}`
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
  if (granularity === "day") return time + direction * 7 * DAY_MILLISECONDS;
  const months = granularity === "week" ? 1 : 12;
  const year = moment.getUTCFullYear();
  const month = moment.getUTCMonth() + direction * months;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return Date.UTC(year, month, Math.min(moment.getUTCDate(), lastDay));
}

/**
 * Re-expresses per-statement gap endpoints for the statements that stand for a point (`indexes`, absolute positions in
 * the full history; `endpoints[index - from]` belongs to statement `index`). A point that stands for several statements
 * follows the previous point across all of them: money is known to be unmoved only if every statement in between says
 * so, and a link is broken if any of them starts, reopens or follows a closed fund. The filled line then crosses the
 * same days as the points the person sees, not the finer statements the step has left out.
 */
export function steppedEndpoints<T extends { readonly cashUnmoved?: boolean; readonly breakBefore?: boolean }>(
  endpoints: readonly T[],
  from: number,
  indexes: readonly number[],
): readonly T[] {
  let begin = from;
  return indexes.flatMap((close) => {
    const members = endpoints.slice(begin - from, close - from + 1);
    begin = close + 1;
    const endpoint = endpoints[close - from];
    if (endpoint === undefined) return [];
    return [
      {
        ...endpoint,
        cashUnmoved: members.every((member) => member.cashUnmoved === true),
        breakBefore: members.some((member) => member.breakBefore === true),
      },
    ];
  });
}
