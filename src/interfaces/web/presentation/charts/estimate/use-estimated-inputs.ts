import { useMemo } from "preact/hooks";
import type { ChartSeries } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateExtents } from "./estimated-gap-layer";
import type { LineMode } from "./line-mode";
import { formatDateLong, parseIsoDate } from "../../../../../core/values/iso-date";

/** Names an inspected date between statements with the shared date format; it is not an observation. */
export function estimatedDateLabel(time: number): string {
  const date = parseIsoDate(new Date(time).toISOString().slice(0, 10));
  return date === null ? "" : formatDateLong(date);
}

function sortedTimes(series: readonly ChartSeries[]): readonly number[] {
  return [...new Set(series.flatMap((entry) => entry.points.map((point) => point.time)))].sort(
    (left, right) => left - right,
  );
}

/**
 * Prepare axes and inspection dates without expanding a gap into daily points. With the line filled, every recorded
 * observation can be inspected and the axes include the illustration; the values table keeps the chart's own points.
 */
export function useEstimatedInputs(
  series: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[] | undefined,
  observations: readonly ChartSeries[] | undefined,
  mode: LineMode,
) {
  const enabled = mode === "filled" && paths !== undefined && observations !== undefined;
  const chartSeries = useMemo(
    () => (enabled ? [...series, estimateExtents(paths, observations)] : series),
    [enabled, series, paths, observations],
  );
  const seriesTimes = useMemo(() => sortedTimes(series), [series]);
  const times = useMemo(
    () => (enabled ? sortedTimes([...series, ...observations]) : seriesTimes),
    [enabled, series, observations, seriesTimes],
  );
  return { enabled, chartSeries, times, seriesTimes };
}
