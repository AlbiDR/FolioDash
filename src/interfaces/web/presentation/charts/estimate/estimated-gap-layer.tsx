import type { JSX } from "preact";
import type { ChartGeometry, ChartSeries, PlottedPoint, PlottedSeries } from "../line-chart-geometry";
import { estimatedGapAt, estimatedGapValue, type EstimatedGapPath } from "./estimated-gap";
import "./estimated-gap.css";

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

/** The assumed path is separate from the recorded points and never writes an observation. */
export function EstimatedGapLayer(props: {
  readonly geometry: ChartGeometry;
  readonly paths: readonly EstimatedGapPath[];
  readonly observations: readonly ChartSeries[];
}): JSX.Element {
  const value = props.observations.find((series) => series.id === "value");
  const points = value?.points ?? [];
  const daily = points.slice(1).flatMap((point, index) => {
    const before = points[index];
    if (
      before === undefined ||
      before.value === null ||
      point.value === null ||
      point.breakBefore === true ||
      point.time - before.time !== DAY
    )
      return [];
    const a = estimateCoordinates(props.geometry, before.time, before.value);
    const b = estimateCoordinates(props.geometry, point.time, point.value);
    return a === null || b === null ? [] : [`M${String(a.x)},${String(a.y)}L${String(b.x)},${String(b.y)}`];
  });
  return (
    <g class="chart-series series-0" aria-hidden="true">
      {daily.map((path) => (
        <path key={path} class="line" d={path} fill="none" />
      ))}
      {props.paths.map((path) => {
        const a = estimateCoordinates(props.geometry, path.start, path.startCents / 100);
        const b = estimateCoordinates(props.geometry, path.middle, path.beforeCashCents / 100);
        const c = estimateCoordinates(props.geometry, path.middle, path.afterCashCents / 100);
        const d = estimateCoordinates(props.geometry, path.end, path.endCents / 100);
        if (a === null || b === null || c === null || d === null) return null;
        return (
          <path
            key={path.start}
            class="line estimated-gap-line"
            fill="none"
            d={`M${String(a.x)},${String(a.y)}L${String(b.x)},${String(b.y)}L${String(c.x)},${String(c.y)}L${String(d.x)},${String(d.y)}`}
          />
        );
      })}
    </g>
  );
}
