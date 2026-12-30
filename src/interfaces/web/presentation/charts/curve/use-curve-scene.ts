import { useMemo } from "preact/hooks";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";
import { EXTENTS } from "../estimate/estimated-gap-layer";
import { ESTIMATED } from "../estimate/market-day";
import type { ChartGeometry, ChartSeries } from "../line-chart-geometry";
import { viewOf } from "../motion/geometry-morph";
import { ringRadius } from "../plot/chart-marks";
import type { PickedLines } from "../inspection/use-picked-lines";
import type { CurveLine, CurveScene, Ring } from "./curve-paint";
import { type ChartCurves, type DailyCurve, curveExtent, curveValue, dayAt } from "./daily-curve";

/** The curve a series is drawn from: its own, or for net invested that of the value line it belongs to. */
function lineOf(curves: ChartCurves, entry: ChartSeries): Omit<CurveLine, "rings"> | null {
  const own = curves.get(entry.id);
  if (own !== undefined) return { id: entry.id, curve: own, shows: "value" };
  const main = curves.get(entry.companionOf ?? (entry.dashed === true ? "value" : ""));
  return main === undefined ? null : { id: entry.id, curve: main, shows: "invested" };
}

const linesOf = (curves: ChartCurves, series: readonly ChartSeries[]) =>
  series.flatMap((entry) => {
    const line = lineOf(curves, entry);
    return line === null ? [] : [{ ...line, points: entry.points }];
  });

/** The days between the recorded points of a line that have a published price. An estimated day is none (owner, 2026-12-30). */
function pricedRings(curve: DailyCurve, points: ChartSeries["points"]): readonly Ring[] {
  const recorded = new Set(points.map(({ time }) => time));
  const [first, last] = [points[0]?.time, points.at(-1)?.time];
  if (curve.factual === null || first === undefined || last === undefined) return [];
  const rings: Ring[] = [];
  for (let time = first; time < last; time += DAY_MILLISECONDS) {
    if (recorded.has(time) || (curve.factual[dayAt(curve, time)] ?? 0) === 0) continue;
    const value = curveValue(curve, time);
    if (value !== null) rings.push({ time, value, kind: "statement" });
  }
  return rings;
}

/** What a chart draws from its curves: every line, with a ring on each point of the chosen step whose value is known. */
export function useCurveScene(
  curves: ChartCurves | null,
  series: readonly ChartSeries[],
  geometry: ChartGeometry,
  /** The axis starts at zero, so nothing is drawn below it. */
  atZero: boolean,
  /** Times at which nothing is held: their points carry no ring. */
  idleAt?: (time: number) => boolean,
  /** One point stands for a day, so every day with a published price is a point too. */
  marksDays = false,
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
    const ringsOn = (points: ChartSeries["points"]): readonly Ring[] =>
      points.flatMap((point): Ring[] => {
        // The two ends of the line have solid dots of their own, and an estimate has no ring.
        const end = point.time === points[0]?.time || point.time === last;
        if (point.value === null || end || point.offStep === true || point.detail === ESTIMATED) return [];
        return [{ time: point.time, value: point.value, kind: point.role === "close" ? "close" : "statement" }];
      });
    return {
      lines: lines.map(({ points, ...line }) => {
        const priced = marksDays && line.shows === "value" ? pricedRings(line.curve, points) : [];
        const rings = line.shows === "value" ? [...ringsOn(points), ...priced] : [];
        return { ...line, rings: idleAt === undefined ? rings : rings.filter(({ time }) => !idleAt(time)) };
      }),
      radius: {
        statement: ringRadius(plotWidth, "statement"),
        close: ringRadius(plotWidth, "close"),
      },
      floor: atZero ? 0 : undefined,
    };
  }, [curves, series, plotWidth, spans, atZero, idleAt, marksDays]);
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
