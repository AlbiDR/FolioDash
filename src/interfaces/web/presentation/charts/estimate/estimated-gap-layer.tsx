import type { ChartGeometry, ChartSeries, PlottedPoint, PlottedSeries } from "../line-chart-geometry";
import { estimatedGapAt, estimatedGapValue, type EstimatedGapPath } from "./estimated-gap";

const DAY = 86_400_000;

/** Values used only to set the axes; this series is never rendered or exposed as recorded data. */
export function estimateExtents(paths: readonly EstimatedGapPath[], observations: readonly ChartSeries[]): ChartSeries {
  return {
    id: "estimated-extents",
    label: "",
    muted: true,
    points: [
      ...observations.flatMap((series) => series.points),
      ...paths.flatMap((path) => [
        { time: path.middle, value: path.beforeCashCents / 100 },
        { time: path.middle, value: path.afterCashCents / 100 },
      ]),
    ],
  };
}

export function estimateCoordinates(
  geometry: ChartGeometry,
  time: number,
  value: number,
): { x: number; y: number } | null {
  if (geometry.domain === null) return null;
  const [first, last] = geometry.domain.time;
  const [low, high] = geometry.domain.value;
  if (first === last || low === high) return null;
  return {
    x: geometry.plot.left + ((time - first) / (last - first)) * geometry.plot.width,
    y: geometry.plot.top + ((high - value) / (high - low)) * geometry.plot.height,
  };
}

/** Insert only the active inspection point; never create a record for each missing date. */
export function estimatedInspection(
  series: readonly PlottedSeries[],
  observations: readonly ChartSeries[],
  paths: readonly EstimatedGapPath[],
  geometry: ChartGeometry,
  time: number | undefined,
): readonly PlottedSeries[] {
  if (time === undefined) return series;
  const gap = estimatedGapAt(paths, time);
  return series.map((entry) => {
    if (entry.markers || entry.muted || entry.points.some((point) => point.time === time)) return entry;
    const recorded = observations
      .find((candidate) => candidate.id === entry.id)
      ?.points.find((point) => point.time === time);
    const value =
      recorded?.value ?? (entry.id === "value" && gap !== null ? (estimatedGapValue(gap, time) ?? NaN) / 100 : null);
    if (value === null || !Number.isFinite(value)) return entry;
    const at = estimateCoordinates(geometry, time, value);
    if (at === null) return entry;
    const point: PlottedPoint = {
      seriesId: entry.id,
      time,
      value,
      detail: recorded === undefined ? "Estimated" : (recorded.detail ?? null),
      role: recorded === undefined ? "estimate" : (recorded.role ?? null),
      ...at,
    };
    return { ...entry, points: [...entry.points, point] };
  });
}

/** Straight runs through recorded values and the illustrated jumps between them, in the chart's own line and area shape. */
export interface FilledShapes {
  readonly paths: readonly string[];
  readonly areas: readonly string[];
}

/**
 * The value line drawn through every recorded statement, crossing an eligible gap by its illustration. A lifecycle
 * break, a missing value or an interval without an illustration splits the line, so nothing unrelated is joined.
 */
export function filledShapes(
  geometry: ChartGeometry,
  paths: readonly EstimatedGapPath[],
  observations: readonly ChartSeries[],
): FilledShapes {
  const recorded = (observations.find((series) => series.id === "value")?.points ?? []).toSorted(
    (left, right) => left.time - right.time,
  );
  const byStart = new Map(paths.map((path) => [path.start, path]));
  const base = geometry.plot.top + geometry.plot.height;
  const lines: string[] = [];
  const areas: string[] = [];
  let run: { x: number; y: number }[] = [];
  let previous: number | null = null;
  const at = (time: number, cents: number) => estimateCoordinates(geometry, time, cents / 100);
  const flush = (): void => {
    const first = run[0];
    const last = run[run.length - 1];
    if (run.length >= 2 && first !== undefined && last !== undefined) {
      const line = run
        .map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(2)},${point.y.toFixed(2)}`)
        .join("");
      lines.push(line);
      areas.push(`${line}L${last.x.toFixed(2)},${base.toFixed(2)}L${first.x.toFixed(2)},${base.toFixed(2)}Z`);
    }
    run = [];
  };
  for (const point of recorded) {
    if (point.value === null) {
      flush();
      previous = null;
      continue;
    }
    const here = estimateCoordinates(geometry, point.time, point.value);
    if (here === null) continue;
    const gap: EstimatedGapPath | undefined = previous === null ? undefined : byStart.get(previous);
    const joined =
      previous !== null &&
      point.breakBefore !== true &&
      (point.time - previous <= DAY || (gap !== undefined && gap.end === point.time));
    if (!joined) flush();
    if (joined && gap !== undefined && gap.end === point.time) {
      const before = at(gap.middle, gap.beforeCashCents);
      const after = at(gap.middle, gap.afterCashCents);
      if (before !== null && after !== null) run.push(before, after);
    }
    run.push(here);
    previous = point.time;
  }
  flush();
  return { paths: lines, areas };
}
