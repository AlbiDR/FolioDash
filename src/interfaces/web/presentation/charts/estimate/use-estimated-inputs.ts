import { useMemo } from "preact/hooks";
import type { ChartSeries } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateExtents } from "./estimated-gap-layer";
import type { LineMode } from "./line-mode";
import { parseIsoDate } from "../../../../../core/values/iso-date";
import { dayName, type ObservationName } from "../inspection/observation-name";

/** Names an inspected day between statements in the shape of an observation's name; it is not an observation. */
export function estimatedName(time: number): ObservationName {
  const date = parseIsoDate(new Date(time).toISOString().slice(0, 10));
  return date === null ? { date: "", kind: "Estimated" } : dayName(date, "Estimated");
}

/** The times at which some line has a value: a statement where nothing is held has nothing to inspect. */
function sortedTimes(series: readonly ChartSeries[]): readonly number[] {
  const held = series.flatMap((entry) => entry.points.filter((point) => point.value !== null));
  return [...new Set(held.map((point) => point.time))].sort((left, right) => left - right);
}

/**
 * The chart's series with each dashed one (net invested) drawn through every recorded observation, as the filled value
 * line is, not only through the points of the chosen step: money is added on a statement's date, so a short range at a
 * coarse step would otherwise start the line late, or leave it with fewer than two points and no line at all. A dashed
 * series with no recorded counterpart keeps its own points.
 */
export function withRecordedSteps(
  series: readonly ChartSeries[],
  observations: readonly ChartSeries[],
): readonly ChartSeries[] {
  return series.map((entry) =>
    entry.dashed === true ? (observations.find((recorded) => recorded.id === entry.id) ?? entry) : entry,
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
    () => (enabled ? [...withRecordedSteps(series, observations), estimateExtents(paths, observations)] : series),
    [enabled, series, paths, observations],
  );
  const seriesTimes = useMemo(() => sortedTimes(series), [series]);
  const times = useMemo(
    () => (enabled ? sortedTimes([...series, ...observations]) : seriesTimes),
    [enabled, series, observations, seriesTimes],
  );
  return { enabled, chartSeries, times, seriesTimes };
}
