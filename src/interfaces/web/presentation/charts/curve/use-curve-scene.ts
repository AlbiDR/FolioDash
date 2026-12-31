import { useMemo } from "preact/hooks";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";
import { EXTENTS } from "../estimate/estimated-gap-layer";
import type { ChartGeometry, ChartSeries } from "../line-chart-geometry";
import { viewOf } from "../motion/chart-view";
import { dotKind } from "../estimate/market-day";
import { dotSize } from "../plot/chart-marks";
import type { PickedLines } from "../inspection/use-picked-lines";
import type { CurveLine, CurveScene, Dot } from "./curve-paint";
import { type ChartCurves, type DailyCurve, curveExtent, curveValue, dayAt } from "./daily-curve";

/** The curve a series is drawn from: its own, or for net invested that of the value line it belongs to. */
function lineOf(curves: ChartCurves, entry: ChartSeries): Omit<CurveLine, "dots"> | null {
  const own = curves.get(entry.id);
  if (own !== undefined) return { id: entry.id, curve: own, shows: "value" };
  const main = curves.get(entry.companionOf ?? (entry.dashed === true ? "value" : ""));
  return main === undefined ? null : { id: entry.id, curve: main, shows: "invested" };
}

const linesOf = (curves: ChartCurves, series: readonly ChartSeries[]) =>
  series.flatMap((entry) => {
    const line = lineOf(curves, entry);
    return line === null ? [] : [{ ...line, points: entry.points, idle: entry.idle ?? [] }];
  });

/** The days between the recorded points of a line: a published price where there is one, an estimate where there is none. */
function dayDots(curve: DailyCurve, points: ChartSeries["points"]): readonly Dot[] {
  const recorded = new Set(points.map(({ time }) => time));
  const [first, last] = [points[0]?.time, points.at(-1)?.time];
  if (first === undefined || last === undefined) return [];
  const dots: Dot[] = [];
  for (let time = first; time < last; time += DAY_MILLISECONDS) {
    if (recorded.has(time)) continue;
    const value = curveValue(curve, time);
    const priced = (curve.factual?.[dayAt(curve, time)] ?? 0) > 0;
    if (value !== null) dots.push({ time, value, kind: priced ? "market" : "estimate" });
  }
  return dots;
}

/** What a chart draws from its curves: every line, with a dot on each point of the chosen step (UI-57). */
export function useCurveScene(
  curves: ChartCurves | null,
  series: readonly ChartSeries[],
  geometry: ChartGeometry,
  /** The axis starts at zero, so nothing is drawn below it. */
  atZero: boolean,
  /** Times at which nothing is held: their points carry no dot. */
  idleAt?: (time: number) => boolean,
  /** One point stands for a day, so every day between two statements is a point too. */
  marksDays = false,
  /** A chart of many lines, whose dots are smaller. */
  many = false,
): CurveScene | null {
  const spans = viewOf(geometry) !== null;
  const plotWidth = geometry.plot.width;
  return useMemo(() => {
    // A single day has no span to look at: it is drawn as the points it has.
    if (curves === null || !spans) return null;
    const lines = linesOf(curves, series);
    const last = lines.reduce((newest, { shows, points }) => {
      const end = shows === "value" ? (points.at(-1)?.time ?? newest) : newest;
      return Math.max(newest, end);
    }, -Infinity);
    const dotsOn = (points: ChartSeries["points"]): readonly Dot[] =>
      points.flatMap((point): Dot[] => {
        // The two ends of the line have solid dots of their own.
        const end = point.time === points[0]?.time || point.time === last;
        if (point.value === null || end || point.offStep === true) return [];
        return [{ time: point.time, value: point.value, kind: dotKind(point) }];
      });
    return {
      lines: lines.map(({ points, idle, ...line }) => {
        const held = (time: number): boolean =>
          idleAt?.(time) !== true && !idle.some(({ from, to }) => time >= from && time <= to);
        const between = marksDays && line.shows === "value" ? dayDots(line.curve, points) : [];
        const dots = line.shows === "value" ? [...dotsOn(points), ...between].sort((a, b) => a.time - b.time) : [];
        return { ...line, dots: dots.filter(({ time }) => held(time)) };
      }),
      sizes: {
        estimate: dotSize(plotWidth, "estimate", many),
        market: dotSize(plotWidth, "market", many),
        statement: dotSize(plotWidth, "statement", many),
      },
      floor: atZero ? 0 : undefined,
    };
  }, [curves, series, plotWidth, spans, atZero, idleAt, marksDays, many]);
}

/**
 * The series with every day of the curves among what the value axis has to hold, whatever step is chosen, and what the
 * axis fits then. While it fits some lines only (`fit`), the days are those of these lines.
 */
export function withCurveExtent(
  series: readonly ChartSeries[],
  curves: ChartCurves | null,
  fit: PickedLines | undefined,
  /** The only lines drawn, from close up; undefined when all are. */
  drawnOnly: PickedLines | undefined,
): { readonly chartSeries: readonly ChartSeries[]; readonly fit: PickedLines | undefined } {
  if (curves === null) return { chartSeries: series, fit };
  const recorded = series.filter(({ id }) => id !== EXTENTS.id);
  let [from, to] = [Infinity, -Infinity];
  for (const { points } of recorded)
    for (const { time, value } of points) if (value !== null) [from, to] = [Math.min(from, time), Math.max(to, time)];
  const held = linesOf(curves, recorded).filter(({ id }) => (drawnOnly ?? fit)?.has(id) !== false);
  const values =
    from > to
      ? []
      : held.flatMap(({ curve, shows }) =>
          [curve, ...(curve.daily === undefined ? [] : [curve.daily])].flatMap(
            (each) => curveExtent(each, from, to, shows) ?? [],
          ),
        );
  if (values.length === 0) return { chartSeries: series, fit };
  const extents: ChartSeries = {
    ...EXTENTS,
    points: [Math.min(...values), Math.max(...values)].map((value) => ({ time: to, value })),
  };
  return {
    chartSeries: [...recorded, extents],
    fit: fit === undefined ? undefined : new Set([...fit, EXTENTS.id]),
  };
}
