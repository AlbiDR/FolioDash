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

/** Whether a trading day lies between two days, so that something is not known there. A weekend misses nothing. */
export function missesDay(from: number, to: number): boolean {
  for (let time = from + DAY_MILLISECONDS; time < to; time += DAY_MILLISECONDS)
    if (![0, 6].includes(new Date(time).getUTCDay())) return true;
  return false;
}

/** A stretch of the line where part of the value is estimated, and how large that part is, from 0 to 1. */
export interface QuietStretch {
  readonly from: number;
  readonly to: number;
  readonly share: number;
}

/** Where the line is estimated, wholly between days without prices and partly where only some funds have one. */
export function quietStretches(paths: readonly EstimatedGapPath[]): readonly QuietStretch[] {
  const zones: QuietStretch[] = [];
  for (const path of paths) {
    let before = path.start;
    for (const day of path.known ?? []) {
      if (missesDay(before, day.time)) zones.push({ from: before, to: day.time, share: 1 });
      if (day.real < 1) {
        const last = zones.at(-1);
        const from = day.time - DAY_MILLISECONDS / 2;
        const to = day.time + DAY_MILLISECONDS / 2;
        if (last !== undefined && last.share < 1 && !missesDay(last.to, from))
          zones[zones.length - 1] = { ...last, to };
        else zones.push({ from, to, share: 1 - day.real });
      }
      before = day.time;
    }
    if (path.tail !== true && missesDay(before, path.end)) zones.push({ from: before, to: path.end, share: 1 });
  }
  return zones;
}
