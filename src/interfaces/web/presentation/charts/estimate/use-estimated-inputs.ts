import { useMemo } from "preact/hooks";
import type { ChartPoint, ChartSeries } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { ESTIMATED, leavesDaysOut, marketDayAt, marketKind, stepStops, tailOf } from "./market-day";
import { estimateExtents } from "./estimated-gap-layer";
import { parseIsoDate } from "../../../../../core/values/iso-date";
import { centsToEuros } from "../../../../../core/values/money";
import { dayName, type ObservationName } from "../inspection/observation-name";

/** Names an inspected day between statements in the shape of an observation's name; it is not an observation. */
export function estimatedName(time: number, paths?: readonly EstimatedGapPath[]): ObservationName {
  const date = parseIsoDate(new Date(time).toISOString().slice(0, 10));
  const market = marketDayAt(paths, time);
  const kind = market === null ? ESTIMATED : marketKind(market);
  return date === null ? { date: "", kind } : dayName(date, kind);
}

/** Names a point of the value line that is no statement: a published price, or an estimate on the date a step stands for. */
export function pointName(observations: readonly ChartSeries[] | undefined, time: number): ObservationName | null {
  const point = observations?.find(({ id }) => id === "value")?.points.find((entry) => entry.time === time);
  const date = parseIsoDate(new Date(time).toISOString().slice(0, 10));
  return date === null || point?.role !== "estimate" ? null : dayName(date, point.detail ?? ESTIMATED);
}

/** The times at which some line has a value: a statement where nothing is held has nothing to inspect. */
function sortedTimes(series: readonly ChartSeries[]): readonly number[] {
  const held = series.flatMap((entry) => entry.points.filter((point) => point.value !== null));
  return [...new Set(held.map((point) => point.time))].sort((left, right) => left - right);
}

/**
 * The chart's series with each dashed one (net invested) drawn through the same observations as the filled value line,
 * which are the points of the chosen step. A dashed series with no counterpart among them keeps its own points.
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
 * The lines end at the newest published price, which is the latest point and the figures shown at rest. Money put in stays
 * as it was after the last statement, so its dashed line goes on beside the prices.
 */
export function withTail(series: readonly ChartSeries[], tail: EstimatedGapPath | undefined): readonly ChartSeries[] {
  if (tail === undefined) return series;
  return series.map((entry) => {
    const last = entry.points.at(-1);
    if (last?.time !== tail.start || (entry.dashed !== true && entry.id !== "value")) return entry;
    const newest = tail.days?.at(-1);
    const end: ChartPoint =
      entry.dashed === true
        ? { ...last, time: tail.end }
        : {
            time: tail.end,
            value: centsToEuros(tail.endCents),
            role: "estimate",
            ...(newest === undefined ? {} : { detail: marketKind(newest) }),
          };
    return { ...entry, points: [...entry.points, end] };
  });
}

/** What the chart lists and pages through: its own points, and the days a published price draws between them. */
export function withListedDays(
  series: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[],
): readonly ChartSeries[] {
  const days = paths.flatMap((path) =>
    (path.days ?? []).map((day) => ({ day, held: path.heldNetInvestedCents ?? null })),
  );
  if (days.length === 0) return series;
  return series.map((entry) => {
    if (entry.markers === true || entry.muted === true) return entry;
    const added = days.map(({ day, held }) => ({
      time: day.time,
      value: centsToEuros(entry.dashed === true ? held : day.cents),
    }));
    return { ...entry, points: [...entry.points, ...added].sort((one, other) => one.time - other.time) };
  });
}

/**
 * Prepare axes and inspection dates without expanding a gap into daily points. With the line filled, every recorded
 * observation can be inspected and the axes include the illustration; the values table keeps the chart's own points and the days a
 * published price draws.
 */
export function useEstimatedInputs(
  series: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[] | undefined,
  observations: readonly ChartSeries[] | undefined,
) {
  const enabled = paths !== undefined && observations !== undefined;
  const tail = tailOf(paths);
  const chartSeries = useMemo(
    () =>
      enabled
        ? [...withTail(withRecordedSteps(series, observations), tail), estimateExtents(paths, observations)]
        : series,
    [enabled, series, paths, observations],
  );
  const listed = useMemo(() => (enabled ? withListedDays(series, paths) : series), [enabled, series, paths]);
  const seriesTimes = useMemo(() => sortedTimes(listed), [listed]);
  const times = useMemo(
    () =>
      enabled ? [...sortedTimes([...series, ...observations]), ...(tail === undefined ? [] : [tail.end])] : seriesTimes,
    [enabled, series, observations, seriesTimes, tail],
  );
  // The days a reading can stop at: every one, unless the step draws one point for a month or a week.
  const everyDay = enabled && !leavesDaysOut(paths);
  const stops = useMemo(
    () => (everyDay || !enabled ? times : stepStops(seriesTimes, paths)),
    [enabled, everyDay, times, seriesTimes, paths],
  );
  return { enabled, everyDay, chartSeries, listed, times, stops, seriesTimes };
}
