import { type IsoDate, monthSerial } from "../../../../../../core/values/iso-date";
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
