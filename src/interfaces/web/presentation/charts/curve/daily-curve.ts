import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";
import { centsToEuros } from "../../../../../core/values/money";
import { filledReader } from "../estimate/estimated-gap-layer";
import type { EstimatedGapPath } from "../estimate/estimated-gap";
import type { ChartPoint, ChartSeries } from "../line-chart-geometry";

/**
 * A line of a chart as one value for each day of its whole history. A period is only a part of it that is looked at
 * (curve-drawing.ts). Day, Week and Month each have one, drawn through the points of that step.
 */
export interface DailyCurve {
  /** The first day, in UTC milliseconds. */
  readonly first: number;
  /** The value on each day; not a number where nothing is known, which breaks the line. */
  readonly value: Float64Array;
  /** The value just before money moved. It differs from `value` only on a day the line steps. */
  readonly before: Float64Array;
  /** Whether the line starts anew on a day, although the day before has a value too. */
  readonly starts: ReadonlySet<number>;
  /** How much of each day is factual, from 0 to 1. Absent where the line has no prices, so all of it is as strong. */
  readonly factual: Float64Array | null;
  /** Net invested on each day; not a number where it is not known. It changes only on the day money moves. */
  readonly invested: Float64Array;
  /** The line of every day, for one drawn through fewer points: the axis holds both, so another step does not move it. */
  readonly daily?: DailyCurve;
}

const pointsOf = (series: readonly ChartSeries[], id: string): readonly ChartPoint[] =>
  series.find((entry) => entry.id === id)?.points ?? [];

/** Which day of the curve a time is. */
export const dayAt = (curve: Pick<DailyCurve, "first">, time: number): number =>
  Math.round((time - curve.first) / DAY_MILLISECONDS);

/** What a curve reads on a day. An estimate is always read on the daily one, so a date has one on every range and step. */
export function curveValue(curve: DailyCurve, time: number): number | null {
  const value = curve.value[dayAt(curve, time)];
  return value === undefined || Number.isNaN(value) ? null : value;
}

/** The curve through every recorded value, with the days between them filled, of a whole history day by day. */
export function dailyCurve(
  paths: readonly EstimatedGapPath[],
  observations: readonly ChartSeries[],
): DailyCurve | null {
  const recorded = pointsOf(observations, "value");
  const first = recorded[0]?.time;
  if (first === undefined) return null;
  const last = Math.max(recorded.at(-1)?.time ?? first, paths.at(-1)?.end ?? first);
  const days = dayAt({ first }, last) + 1;
  const at = (time: number): number => dayAt({ first }, time);
  const read = filledReader(paths, observations);
  const value = Float64Array.from({ length: days }, (_, day) => read(first + day * DAY_MILLISECONDS) ?? NaN);
  const starts = new Set<number>();
  for (const point of recorded) {
    if (point.value !== null) value[at(point.time)] = point.value;
    if (point.breakBefore === true) starts.add(at(point.time));
  }
  const before = value.slice();
  for (const path of paths)
    if (path.beforeCashCents !== path.endCents) before[at(path.end)] = centsToEuros(path.beforeCashCents);
  return { first, value, before, starts, factual: factualDays(paths, recorded, days, at), invested: held() };

  function held(): Float64Array {
    const known = new Map(pointsOf(observations, "invested").map((point) => [at(point.time), point.value]));
    let now = NaN;
    return Float64Array.from({ length: days }, (_, day) => (now = known.has(day) ? (known.get(day) ?? NaN) : now));
  }
}

function factualDays(
  paths: readonly EstimatedGapPath[],
  recorded: readonly ChartPoint[],
  days: number,
  at: (time: number) => number,
): Float64Array | null {
  if (!paths.some(({ known }) => (known ?? []).length > 0)) return null;
  const factual = new Float64Array(days);
  for (const point of recorded) if (point.value !== null) factual[at(point.time)] = 1;
  for (const { known } of paths) for (const day of known ?? []) factual[at(day.time)] = day.priced / day.held;
  return factual;
}

/** The line on its way from one step to another: on each day the same share of the way between the two. */
export function mixedCurve(from: DailyCurve, to: DailyCurve, share: number): DailyCurve {
  if (from === to || share >= 1 || from.first !== to.first || from.value.length !== to.value.length) return to;
  const mix = (old: Float64Array, now: Float64Array): Float64Array =>
    now.map((value, day) => {
      const before = old[day] as number;
      return Number.isNaN(before) ? value : before + (value - before) * share;
    });
  return {
    ...to,
    value: mix(from.value, to.value),
    before: mix(from.before, to.before),
    invested: mix(from.invested, to.invested),
  };
}

/** The lowest and the highest value of a line between two times, for the axis to fit. */
export function curveExtent(
  curve: DailyCurve,
  from: number,
  to: number,
  shows: "value" | "invested",
): readonly [low: number, high: number] | null {
  let low = Infinity;
  let high = -Infinity;
  const lines = shows === "value" ? [curve.value, curve.before] : [curve.invested];
  const first = Math.max(0, dayAt(curve, from));
  const last = Math.min(curve.value.length - 1, dayAt(curve, to));
  for (const line of lines)
    // The value before money moved on the first day belongs to the day before it.
    for (let day = line === curve.before ? first + 1 : first; day <= last; day += 1) {
      const value = line[day] as number;
      if (value < low) low = value;
      if (value > high) high = value;
    }
  return low === Infinity ? null : [low, high];
}

/** The curves of a chart by the id of the value line each one draws. */
export type ChartCurves = ReadonlyMap<string, DailyCurve>;
