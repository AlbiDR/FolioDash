import type { ChartGeometry, ChartSeries, PlottedPoint, PlottedSeries } from "../line-chart-geometry";
import { estimatedGapAt, type EstimatedGapPath } from "./estimated-gap";
import { type CurvePoint, monotoneSegments, monotoneReader } from "./monotone";
import { marketDayAt, marketKind, tailOf } from "./market-day";
import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";
import { centsToEuros } from "../../../../../core/values/money";

/**
 * What the line passes between two statements: every day with a published price, or else the half-way value. Between two
 * points of a week or month it passes nothing: each point has a dot, and the dots alone shape the line (UI-55).
 */
function anchorsOf(path: EstimatedGapPath): readonly CurvePoint[] {
  if (path.stepped === true) return [];
  return path.days === undefined || path.days.length === 0
    ? [{ x: path.middle, y: centsToEuros(path.middleCents) }]
    : path.days.map(({ time, cents }) => ({ x: time, y: centsToEuros(cents) }));
}

/** A series of values used only to set the axes; it is never rendered or exposed as recorded data. */
export const EXTENTS = { id: "estimated-extents", label: "", muted: true } as const;

export function estimateExtents(paths: readonly EstimatedGapPath[], observations: readonly ChartSeries[]): ChartSeries {
  return {
    ...EXTENTS,
    points: [
      ...observations.flatMap((series) => series.points),
      ...paths.flatMap((path) => [
        ...anchorsOf(path).map(({ x, y }) => ({ time: x, value: y })),
        { time: path.end, value: centsToEuros(path.beforeCashCents) },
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
  /** What the value line reads on a day without a recorded value; the filled line of these paths unless given. */
  read: (time: number) => number | null = (day) => filledValue(paths, observations, day),
): readonly PlottedSeries[] {
  if (time === undefined) return series;
  const gap = estimatedGapAt(paths, time);
  const market = marketDayAt(paths, time);
  const between = market === null ? "Estimated" : marketKind(market);
  return series.map((entry) => {
    if (entry.markers || entry.muted || entry.points.some((point) => point.time === time)) return entry;
    const recorded = observations
      .find((candidate) => candidate.id === entry.id)
      ?.points.find((point) => point.time === time);
    // Net invested is never estimated: it is shown between statements only when the later one records no money moved.
    const held = entry.id === "invested" && gap !== null ? (gap.heldNetInvestedCents ?? null) : null;
    const value =
      recorded?.value ??
      (entry.id === "value" && gap !== null ? (read(time) ?? NaN) : held === null ? null : centsToEuros(held));
    if (value === null || !Number.isFinite(value)) return entry;
    const at = estimateCoordinates(geometry, time, value);
    if (at === null) return entry;
    const point: PlottedPoint = {
      seriesId: entry.id,
      time,
      value,
      detail: recorded === undefined && held === null ? between : (recorded?.detail ?? null),
      role: recorded === undefined && held === null ? "estimate" : (recorded?.role ?? null),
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
  const base = geometry.plot.top + geometry.plot.height;
  const lines: string[] = [];
  const areas: string[] = [];
  const at = (point: CurvePoint) => estimateCoordinates(geometry, point.x, point.y);
  const xy = (point: { x: number; y: number }) => `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
  for (const run of filledRuns(paths, observations)) {
    let line = "";
    let first: { x: number; y: number } | null = null;
    let last: { x: number; y: number } | null = null;
    for (const segment of run) {
      const start = at(segment[0] as CurvePoint);
      if (start === null) continue;
      // The first segment opens the line; a later one follows the illustrated cash movement straight down or up.
      line += `${line === "" ? "M" : "L"}${xy(start)}`;
      first ??= start;
      last = start;
      for (const cubic of monotoneSegments(segment)) {
        const [c1, c2, to] = [at(cubic.c1), at(cubic.c2), at(cubic.to)];
        if (c1 === null || c2 === null || to === null) continue;
        line += `C${xy(c1)} ${xy(c2)} ${xy(to)}`;
        last = to;
      }
    }
    if (first === null || last === null || !line.includes("C")) continue;
    lines.push(line);
    areas.push(`${line}L${last.x.toFixed(2)},${base.toFixed(2)}L${first.x.toFixed(2)},${base.toFixed(2)}Z`);
  }
  return { paths: lines, areas };
}

/**
 * The filled line in data units (time, euros): each run is joined, and is split into segments at each anchor
 * between two statements and where the illustration steps by its cash movement, at the statement that records it. Each segment is one monotone curve, so it is rounded at every statement without
 * reaching beyond the values it joins. A lifecycle break, a missing value or an interval without an illustration ends
 * the run, so nothing unrelated is joined.
 */
function filledRuns(paths: readonly EstimatedGapPath[], observations: readonly ChartSeries[]): CurvePoint[][][] {
  const recorded = (observations.find((series) => series.id === "value")?.points ?? []).toSorted(
    (left, right) => left.time - right.time,
  );
  const byStart = new Map(paths.map((path) => [path.start, path]));
  const runs: CurvePoint[][][] = [];
  let run: CurvePoint[][] = [];
  let previous: number | null = null;
  const flush = (): void => {
    // A lone point after a step is the recorded value the cash stepped up or down to, so it is kept.
    const kept = run.filter((segment, index) => segment.length >= 2 || (index > 0 && segment.length === 1));
    if (kept.length > 0) runs.push(kept);
    run = [];
  };
  for (const point of recorded) {
    if (point.value === null || !Number.isFinite(point.value)) {
      flush();
      previous = null;
      continue;
    }
    const gap: EstimatedGapPath | undefined = previous === null ? undefined : byStart.get(previous);
    const joined =
      previous !== null &&
      point.breakBefore !== true &&
      (point.time - previous <= DAY_MILLISECONDS || (gap !== undefined && gap.end === point.time));
    if (!joined) flush();
    if (run.length === 0) run.push([]);
    if (joined && gap !== undefined && gap.end === point.time) {
      // The anchors keep the curve's shape; the cash then steps the line at the statement that records it.
      for (const anchor of anchorsOf(gap)) {
        run.at(-1)?.push(anchor);
        run.push([anchor]);
      }
      if (gap.beforeCashCents !== gap.endCents) {
        run.at(-1)?.push({ x: gap.end, y: centsToEuros(gap.beforeCashCents) });
        run.push([]);
      }
    }
    run.at(-1)?.push({ x: point.time, y: point.value });
    previous = point.time;
  }
  const tail = tailOf(paths);
  if (tail !== undefined && tail.start === previous) run.at(-1)?.push(...anchorsOf(tail));
  flush();
  return runs;
}

/** Reads the filled line at any time, on the same curve that is drawn; at a cash movement, the side after it. */
export function filledReader(
  paths: readonly EstimatedGapPath[],
  observations: readonly ChartSeries[],
): (time: number) => number | null {
  const segments = filledRuns(paths, observations)
    .flat()
    .map((points) => ({ points, read: monotoneReader(points) }));
  // The first segment that can hold the time asked for: days are mostly read one after another.
  let start = 0;
  let before = -Infinity;
  return (time) => {
    if (time < before) start = 0;
    before = time;
    while ((segments[start]?.points.at(-1)?.x ?? Infinity) < time) start += 1;
    let value: number | null = null;
    for (let index = start; (segments[index]?.points[0]?.x ?? Infinity) <= time; index += 1) {
      const { points, read } = segments[index] as (typeof segments)[number];
      value = (points.length === 1 && points[0]?.x === time ? points[0].y : read(time)) ?? value;
    }
    return value;
  };
}

/** One reading of `filledReader`. */
export function filledValue(
  paths: readonly EstimatedGapPath[],
  observations: readonly ChartSeries[],
  time: number,
): number | null {
  return filledReader(paths, observations)(time);
}
