import type { MarketDay } from "../../../../../core/prices/market-days";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";
import type { DotKind } from "../plot/chart-marks";
import { type EstimatedGapPath, estimatedGapAt, isNextDay } from "./estimated-gap";

/** What a day with nothing known is named. */
export const ESTIMATED = "Estimated";

/** What a point's dot says of its value, which is also how the reading of that point names it. */
export function dotKind(point: { readonly role?: string | null; readonly detail?: string | null }): DotKind {
  if (point.detail === ESTIMATED) return "estimate";
  return point.role === "estimate" ? "market" : "statement";
}

/** The day a published price gives a value, or null for a statement, an estimated day or a day the step leaves out. */
export function marketDayAt(paths: readonly EstimatedGapPath[] | undefined, time: number): MarketDay | null {
  return estimatedGapAt(paths ?? [], time)?.days?.find((day) => day.time === time) ?? null;
}

/** What a market day is named, saying how many funds have a price where some have none. Without any it is an estimate. */
export function marketKind(day: Pick<MarketDay, "priced" | "held">): string {
  if (day.priced === 0) return ESTIMATED;
  return day.priced === day.held ? "Market" : `Market · ${String(day.priced)} of ${String(day.held)} funds`;
}

/** The stretch after the last statement, which only published prices can draw. */
export function tailOf(paths: readonly EstimatedGapPath[] | undefined): EstimatedGapPath | undefined {
  const last = paths?.at(-1);
  return last?.tail === true ? last : undefined;
}

/** Whether the step draws one point for a month or a week and leaves the days between them out. */
export function leavesDaysOut(paths: readonly EstimatedGapPath[]): boolean {
  return paths.some(({ stepped }) => stepped === true);
}

/** Where a reading stops when the step draws one point for a month or a week: at its points. */
export function stepStops(times: readonly number[], paths: readonly EstimatedGapPath[]): readonly number[] {
  const between = paths.flatMap(({ days }) => (days ?? []).map(({ time }) => time));
  return [...new Set([...times, ...between])].sort((left, right) => left - right);
}

/** A stretch of the line between two known days that is not wholly factual. */
export interface EstimatedStretch {
  readonly from: number;
  readonly to: number;
  /** How much of the value is factual at either end, from 0 to 1: three funds of four with a price are 0.75. */
  readonly start: number;
  readonly end: number;
  /** Whether a day lies between them, where nothing is factual. */
  readonly gap: boolean;
}

/**
 * Where the line is not wholly factual, in order. A statement is always factual, and a price is for the funds it has.
 * The day of the week plays no part: a day with nothing known is an estimate (owner, 2026-12-29).
 */
export function estimatedStretches(paths: readonly EstimatedGapPath[]): readonly EstimatedStretch[] {
  return paths.flatMap((path) => {
    const known = (path.known ?? []).map(({ time, priced, held }) => ({ time, factual: priced / held }));
    const ends = path.tail === true ? [] : [{ time: path.end, factual: 1 }];
    let before = { time: path.start, factual: 1 };
    return [...known, ...ends].flatMap((day): EstimatedStretch[] => {
      const { time: from, factual: start } = before;
      before = day;
      const gap = !isNextDay(from, day.time);
      return gap || start < 1 || day.factual < 1 ? [{ from, to: day.time, start, end: day.factual, gap }] : [];
    });
  });
}

/** A piece of the line between two places a reading can stop, and how much of it is factual, from 0 to 1. */
export interface LineSegment {
  readonly from: number;
  readonly to: number;
  readonly factual: number;
}

/**
 * The line of a step that draws one point for a month or a week, piece by piece. The days inside a piece cannot be read,
 * so it counts as a whole, by the part of its days that is known.
 */
export function lineSegments(paths: readonly EstimatedGapPath[]): readonly LineSegment[] {
  return paths.flatMap((path) => {
    const known = [
      ...(path.known ?? []).map(({ time, priced, held }) => ({ time, factual: priced / held })),
      ...(path.tail === true ? [] : [{ time: path.end, factual: path.endFactual ?? 1 }]),
    ];
    let from = path.start;
    let next = 0;
    return stepStops([path.end], [path]).map((to): LineSegment => {
      let sum = 0;
      for (let day = known[next]; day !== undefined && day.time <= to; day = known[++next]) sum += day.factual;
      const segment = { from, to, factual: sum / Math.max(1, Math.round((to - from) / DAY_MILLISECONDS)) };
      from = to;
      return segment;
    });
  });
}
