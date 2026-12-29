import type { MarketDay } from "../../../../../core/prices/market-days";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";
import { type EstimatedGapPath, estimatedGapAt } from "./estimated-gap";

/** The day a published price gives a value, or null for a statement, an estimated day or a day the step leaves out. */
export function marketDayAt(paths: readonly EstimatedGapPath[] | undefined, time: number): MarketDay | null {
  return estimatedGapAt(paths ?? [], time)?.days?.find((day) => day.time === time) ?? null;
}

/** What a market day is named, saying how many funds have a price where some have none. */
export function marketKind(day: MarketDay): string {
  return day.priced === day.held ? "Market" : `Market · ${String(day.priced)} of ${String(day.held)} funds`;
}

/** The stretch after the last statement, which only published prices can draw. */
export function tailOf(paths: readonly EstimatedGapPath[] | undefined): EstimatedGapPath | undefined {
  const last = paths?.at(-1);
  return last?.tail === true ? last : undefined;
}

/** Whether the step draws one point for a month or a week and leaves other priced days out. */
export function leavesDaysOut(paths: readonly EstimatedGapPath[]): boolean {
  return paths.some(({ days, known }) => (known ?? []).length > (days ?? []).length);
}

/** Where a reading stops when the step draws one point for a month or a week: at its points, and at its estimates. */
export function stepStops(times: readonly number[], paths: readonly EstimatedGapPath[]): readonly number[] {
  const between = paths.flatMap(({ days, estimates }) => [
    ...(days ?? []).map(({ time }) => time),
    ...(estimates ?? []),
  ]);
  return [...new Set([...times, ...between])].sort((left, right) => left - right);
}

/** A stretch of the line between two known days that is not wholly factual. */
export interface EstimatedStretch {
  readonly from: number;
  readonly to: number;
  /** How much of the value is factual at either end, from 0 to 1: three funds of four with a price are 0.75. */
  readonly start: number;
  readonly end: number;
  /** Whether a day that can be read lies between them, where nothing is factual. */
  readonly gap: boolean;
}

/**
 * Whether a day without a price or a statement can be read between two days. Daily reads every day, so any day counts,
 * weekends too. Weekly and Monthly never stop on a weekend, so one between two prices hides nothing there.
 */
function readsBetween(from: number, to: number, everyDay: boolean): boolean {
  for (let time = from + DAY_MILLISECONDS; time < to; time += DAY_MILLISECONDS)
    if (everyDay || ![0, 6].includes(new Date(time).getUTCDay())) return true;
  return false;
}

/** Where the line is not wholly factual, in order. A statement is always factual, and a price is for the funds it has. */
export function estimatedStretches(paths: readonly EstimatedGapPath[]): readonly EstimatedStretch[] {
  const everyDay = !leavesDaysOut(paths);
  return paths.flatMap((path) => {
    const known = (path.known ?? []).map(({ time, priced, held }) => ({ time, factual: priced / held }));
    const ends = path.tail === true ? [] : [{ time: path.end, factual: 1 }];
    let before = { time: path.start, factual: 1 };
    return [...known, ...ends].flatMap((day): EstimatedStretch[] => {
      const { time: from, factual: start } = before;
      before = day;
      const gap = readsBetween(from, day.time, everyDay);
      return gap || start < 1 || day.factual < 1 ? [{ from, to: day.time, start, end: day.factual, gap }] : [];
    });
  });
}
