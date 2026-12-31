import type { DailyCurve } from "../curve/daily-curve";
import type { ChartPoint } from "../line-chart-geometry";

const DAY = 86_400_000;

/** A curve that goes straight from each recorded value to the next, for a synthetic chart. Unknown after a missing value. */
export function straightCurve(
  points: readonly ChartPoint[],
  invested: readonly ChartPoint[] = [],
  daily?: DailyCurve,
): DailyCurve {
  const first = points[0]?.time ?? 0;
  const days = Math.round(((points.at(-1)?.time ?? first) - first) / DAY) + 1;
  const read = (known: readonly ChartPoint[]): Float64Array =>
    Float64Array.from({ length: days }, (_, day) => {
      const time = first + day * DAY;
      const next = known.findIndex((point) => point.time >= time);
      const [from, to] = [known[Math.max(0, next - 1)], known[next]];
      if (from?.value == null || to?.value == null) return NaN;
      return to.time === from.time || to.time === time
        ? to.value
        : from.value + ((to.value - from.value) * (time - from.time)) / (to.time - from.time);
    });
  const value = read(points);
  return {
    first,
    value,
    before: value,
    starts: new Set(),
    factual: null,
    tones: null,
    invested: read(invested),
    ...(daily === undefined ? {} : { daily }),
  };
}
