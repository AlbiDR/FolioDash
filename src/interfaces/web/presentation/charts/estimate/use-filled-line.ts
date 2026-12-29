import { useMemo, useRef } from "preact/hooks";
import type { ChartGeometry, ChartSeries } from "../line-chart-geometry";
import { followPointer, magnetX, nextSpeed } from "../inspection/magnet";
import { estimatedGapAt, type EstimatedGapPath } from "./estimated-gap";
import { lineStrength } from "./line-strength";
import { leavesDaysOut, marketDayAt, missesDay } from "./market-day";
import { estimateCoordinates, filledShapes } from "./estimated-gap-layer";
import { useEstimatedInputs } from "./use-estimated-inputs";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";

/**
 * The inputs of a chart that fills the days between statements. The value line is always the filled one, through the
 * points of the chosen step, so a chart is filled exactly when it is given the gaps and observations to fill.
 */
export function useFilledInputs(
  series: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[] | undefined,
  observations: readonly ChartSeries[] | undefined,
) {
  const inputs = useEstimatedInputs(series, paths, observations);
  return { offered: paths !== undefined && observations !== undefined, ...inputs };
}

/**
 * The filled line's shapes and the date a pointer reads along it. A pointer leans toward recorded observations
 * (inspection/magnet.ts).
 */
export function useFilledGeometry(
  geometry: ChartGeometry,
  paths: readonly EstimatedGapPath[] | undefined,
  observations: readonly ChartSeries[] | undefined,
  enabled: boolean,
  times: readonly number[],
) {
  const pointer = useRef<{
    readonly x: number;
    readonly at: number;
    readonly speed: number;
    readonly reading: number;
    readonly time: number;
  } | null>(null);
  const filled = useMemo(
    () =>
      paths === undefined || observations === undefined || geometry.empty
        ? null
        : { ...filledShapes(geometry, paths, observations), strength: lineStrength(geometry, paths) },
    [geometry, paths, observations],
  );
  const targets = useMemo(
    () =>
      enabled
        ? times.flatMap((time) => {
            const x = estimateCoordinates(geometry, time, 0)?.x;
            return x === undefined ? [] : [{ time, x }];
          })
        : [],
    [enabled, times, geometry],
  );
  return {
    filled,
    /** The day a pointer at `x` reads, pulled toward a recorded observation, or null when the line is not filled. */
    timeAt(x: number, at: number): number | null {
      const first = times[0];
      const last = times.at(-1);
      if (!enabled || first === undefined || last === undefined || first === last) return null;
      const previous = pointer.current;
      const speed = nextSpeed(previous, x, at);
      const pulled = magnetX(
        x,
        targets.map((target) => target.x),
        speed,
      );
      const reading = followPointer(previous, x, pulled.x);
      // A held reading keeps the day it read; otherwise a landing reads its statement and any other place its day.
      const time =
        previous !== null && reading === previous.reading
          ? previous.time
          : reading === pulled.x && pulled.landed !== null
            ? (targets[pulled.landed]?.time ??
              dateAtChartPosition(first, last, geometry.plot.left, geometry.plot.width, reading))
            : dateAtChartPosition(first, last, geometry.plot.left, geometry.plot.width, reading);
      pointer.current = { x, at, speed, reading, time };
      return restOnRecorded(paths, times, time);
    },
    /** Forget the pointer's speed when it leaves, so its next arrival starts slow. */
    release(): void {
      pointer.current = null;
    },
  };
}

/** The whole day nearest a position on the plot, between the first and last dates. */
function dateAtChartPosition(first: number, last: number, left: number, width: number, x: number): number {
  const fraction = Math.max(0, Math.min(1, (x - left) / width));
  return first + Math.round(((last - first) * fraction) / DAY_MILLISECONDS) * DAY_MILLISECONDS;
}

/**
 * Between published prices nothing is estimated on a weekend, so a pointer there rests on the nearest day drawn. Any other day of the gap is read as it is.
 */
function restOnMarket(paths: readonly EstimatedGapPath[], gap: EstimatedGapPath, time: number): number {
  if (gap.days === undefined || gap.days.length === 0 || marketDayAt(paths, time) !== null) return time;
  const before = gap.days.findLast((day) => day.time < time)?.time ?? gap.start;
  const after = gap.days.find((day) => day.time > time)?.time ?? gap.end;
  if (missesDay(before, after)) return time;
  return time - before <= after - time ? before : after;
}

function nearestOf(times: readonly number[], time: number): number {
  let nearest = time;
  let distance = Infinity;
  for (const candidate of times) {
    const apart = Math.abs(candidate - time);
    if (apart < distance) {
      distance = apart;
      nearest = candidate;
    }
  }
  return nearest;
}

/**
 * Where the step draws one point for a month or a week, a pointer rests on those points alone, all along the line. On
 * Daily, or without prices, a day with no recorded value and no estimate has nothing to read, so a pointer over it rests on the nearest recorded
 * time. Any other day is read as it is.
 */
export function restOnRecorded(
  paths: readonly EstimatedGapPath[] | undefined,
  times: readonly number[],
  time: number,
): number {
  if (paths === undefined || times.includes(time)) return time;
  if (leavesDaysOut(paths))
    return nearestOf([...times, ...paths.flatMap(({ days }) => (days ?? []).map((day) => day.time))], time);
  const gap = estimatedGapAt(paths, time);
  return gap === null ? nearestOf(times, time) : restOnMarket(paths, gap, time);
}
