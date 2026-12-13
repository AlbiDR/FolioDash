import { useMemo, useRef } from "preact/hooks";
import type { ChartGeometry, ChartSeries } from "../line-chart-geometry";
import { useChartChoice } from "../choices/chart-choices";
import { followPointer, magnetX, nextSpeed } from "../inspection/magnet";
import { estimatedGapAt, type EstimatedGapPath } from "./estimated-gap";
import { estimateCoordinates, filledShapes } from "./estimated-gap-layer";
import { LINE_MODES } from "./line-mode";
import { useEstimatedInputs } from "./use-estimated-inputs";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";

/**
 * The line choice for a chart that can fill the days between statements. Filled is the default, and the choice lasts
 * for the browser session, so the Portfolio and every fund open the way the person last left them.
 */
export function useLineChoice(
  series: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[] | undefined,
  observations: readonly ChartSeries[] | undefined,
) {
  const [mode, setMode] = useChartChoice("line", LINE_MODES, "filled");
  const inputs = useEstimatedInputs(series, paths, observations, mode);
  return { mode, setMode, offered: paths !== undefined && observations !== undefined, ...inputs };
}

/**
 * The filled line's shapes and the date a pointer reads along it. Both lines are drawn while one is shown, so switching
 * crossfades in the chart's own style. While filled, a pointer leans toward recorded observations (inspection/magnet.ts).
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
        : filledShapes(geometry, paths, observations),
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
 * A day with no recorded value and no estimate has nothing to read, so a pointer over it rests on the nearest recorded
 * time. Any other day is read as it is.
 */
export function restOnRecorded(
  paths: readonly EstimatedGapPath[] | undefined,
  times: readonly number[],
  time: number,
): number {
  if (paths === undefined || times.includes(time) || estimatedGapAt(paths, time) !== null) return time;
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
