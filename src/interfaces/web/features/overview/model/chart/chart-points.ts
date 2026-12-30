import { DAY_MILLISECONDS } from "../../../../../../core/values/iso-date";
import type { ChartRange } from "./chart-range";

/** What one chart point stands for: every day with a value, or the last weekday of a week or a month (step-points.ts). */
export type Granularity = "day" | "week" | "month";

export const GRANULARITIES: readonly {
  readonly id: Granularity;
  /** As its button says it, which reads as "one point per" and this. */
  readonly label: string;
  readonly adjective: string;
}[] = [
  { id: "day", label: "Day", adjective: "daily" },
  { id: "week", label: "Week", adjective: "weekly" },
  { id: "month", label: "Month", adjective: "monthly" },
];

/**
 * Each range's own step, so a point stays readable at any length: daily for a month or a quarter (a weekly step would
 * leave a handful of points), weekly up to a year, monthly beyond it (owner, 2026-12-20).
 */
export function autoGranularity(range: ChartRange): Granularity {
  if (range === "1W" || range === "2W" || range === "1M" || range === "3M") return "day";
  return range === "3Y" || range === "All" ? "month" : "week";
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
