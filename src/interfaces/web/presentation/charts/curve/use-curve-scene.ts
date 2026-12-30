import { useMemo } from "preact/hooks";
import { ESTIMATED } from "../estimate/market-day";
import type { ChartGeometry, ChartSeries } from "../line-chart-geometry";
import { viewOf } from "../motion/geometry-morph";
import { ringRadius } from "../plot/chart-marks";
import type { CurveScene, Ring } from "./curve-paint";
import { curveExtent, type DailyCurve } from "./daily-curve";

/** What a chart draws from its curve: the curve itself and a ring on each point of the chosen step. */
export function useCurveScene(
  curve: DailyCurve | null,
  series: readonly ChartSeries[],
  geometry: ChartGeometry,
): CurveScene | null {
  const spans = viewOf(geometry) !== null;
  const plotWidth = geometry.plot.width;
  return useMemo(() => {
    // A single day has no span to look at: it is drawn as the points it has.
    if (curve === null || !spans) return null;
    const points = series.find((entry) => entry.id === "value")?.points ?? [];
    const last = points.at(-1)?.time;
    const rings = points.flatMap((point): Ring[] => {
      // The newest value has a solid dot of its own.
      if (point.value === null || point.time === last) return [];
      const kind = point.detail === ESTIMATED ? "estimate" : point.role === "close" ? "close" : "statement";
      return [{ time: point.time, value: point.value, kind }];
    });
    const radius = {
      statement: ringRadius(plotWidth, "statement"),
      close: ringRadius(plotWidth, "close"),
      estimate: ringRadius(plotWidth, "estimate"),
    };
    return { curve, rings, radius };
  }, [curve, series, plotWidth, spans]);
}

/** The series with the days of the curve among what the value axis has to hold, whatever step is chosen. */
export function withCurveExtent(
  series: readonly ChartSeries[],
  curve: DailyCurve | null,
  withInvested: boolean,
): readonly ChartSeries[] {
  if (curve === null) return series;
  const times = series.flatMap((entry) => entry.points.filter(({ value }) => value !== null).map(({ time }) => time));
  const from = times.reduce((low, time) => Math.min(low, time), Infinity);
  const to = times.reduce((high, time) => Math.max(high, time), -Infinity);
  const extent = from <= to ? curveExtent(curve, from, to, withInvested) : null;
  if (extent === null) return series;
  return series.map((entry) =>
    entry.id === "estimated-extents" ? { ...entry, points: extent.map((value) => ({ time: to, value })) } : entry,
  );
}
