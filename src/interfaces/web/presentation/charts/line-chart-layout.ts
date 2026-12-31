import type { ChartGeometry } from "./line-chart-geometry";
import { staysNearest } from "../../shared/motion/page/past-border";
import { type FundColor, fundClass } from "../fund-color";

/** How far the lines across a chart run past each end of its line: the same on both sides (owner, 2026-12-30). */
export const GUIDE_OVERHANG = 4;
// Value labels sit on the right, inside the card, as in Apple's Stocks.
export const LAYOUT = {
  width: 720,
  height: 300,
  margin: { top: 12, right: 78, bottom: 28, left: GUIDE_OVERHANG },
} as const;
/** The tallest the plot grows to fill a card, so a very tall neighbour cannot stretch it past a readable shape. */
export const FILL_MAX_HEIGHT = 600;
/** Nor taller than three quarters of its width: a time series stays a wide shape even when its neighbour is tall. A
 * card the plot cannot fill ends at its content instead of holding an empty band (sizing/use-chart-size.ts). */
export const FILL_MAX_RATIO = 0.75;
// Series share one line style and differ only by colour: they are the same measure from different sources.
// Lines that are not one fund: a value, what it is compared with, and the checkpoints (.series-0 to .series-2, charts.css).
const STYLE_COUNT = 3;

function styleClass(index: number, slot: number | null, fundColor: FundColor | null): string {
  return fundColor === null ? `series-${String((slot ?? index) % STYLE_COUNT)}` : fundClass(fundColor);
}

/**
 * A series' color plus its dashed look: the one class string every mark of that series carries. A mark of a fund's series
 * also carries `fundStyle(entry.fundColor)`, which names a held fund's color and holds a sold fund's shade.
 */
export function seriesClass(
  index: number,
  entry: { readonly slot: number | null; readonly fundColor: FundColor | null; readonly dashed: boolean },
): string {
  return `${styleClass(index, entry.slot, entry.fundColor)}${entry.dashed ? " dashed" : ""}`;
}

/** Most statements a chart's history may hold for its value lines to carry a ring on each (design-studies.md). */
export const RING_MAX_STATEMENTS = 24;

/** A plain value line: not net invested (dashed), not a quiet companion, not a set of checkpoint markers. */
export function isValueLine(entry: {
  readonly dashed: boolean;
  readonly muted: boolean;
  readonly markers: boolean;
}): boolean {
  return !entry.dashed && !entry.muted && !entry.markers;
}

/**
 * Whether a chart's value lines carry a ring on each statement. The rule counts the statements of the chart's whole
 * history, across its value lines, not one line's points and not the width: every value line of one chart has rings or
 * none does, so a fund held for a few months is not ringed beside funds that are not, and a first measurement of the
 * width cannot switch them on. A chart that lets the reader choose how granular its points are (Performance) rings every
 * point it plots, however many: the choice is the way to thin them, and every point is a record.
 */
export function statementRings(
  series: readonly {
    readonly dashed: boolean;
    readonly muted: boolean;
    readonly markers: boolean;
    readonly points: readonly { readonly time: number }[];
  }[],
  rings: "auto" | "always" = "auto",
): boolean {
  if (rings === "always") return true;
  const times = new Set(series.filter(isValueLine).flatMap((entry) => entry.points.map(({ time }) => time)));
  return times.size <= RING_MAX_STATEMENTS;
}

/** How far past the middle between two points a pointer moves before the reading changes: more than a resting hand moves it. */
export const READING_MARGIN = 2;

/** The time whose point sits nearest to `x`, or null when there are no points. The time that is `held` stays on a border. */
export function nearestTime(
  xByTime: ReadonlyMap<number, number>,
  x: number,
  held: number | null = null,
): number | null {
  const next = nearestTo(xByTime, x);
  if (held === null || next === null || held === next) return next;
  const [from, to] = [xByTime.get(held), xByTime.get(next)];
  if (from === undefined || to === undefined) return next;
  const stays = staysNearest(Math.abs(from - x), Math.abs(to - x), Math.abs(from - to), READING_MARGIN);
  return stays ? held : next;
}

function nearestTo(xByTime: ReadonlyMap<number, number>, x: number): number | null {
  let nearest: number | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const [time, at] of xByTime) {
    if (Math.abs(at - x) < distance) {
      distance = Math.abs(at - x);
      nearest = time;
    }
  }
  return nearest;
}

/** Where each time's point sits along the plot, across every series. */
export function positionsByTime(
  series: readonly { readonly points: readonly { readonly time: number; readonly x: number }[] }[],
): Map<number, number> {
  return new Map(series.flatMap((entry) => entry.points.map((point) => [point.time, point.x] as const)));
}

/** The newest of `times` that a line (not a checkpoint) has an observation at, else the newest time. */
export function latestLineTime(
  series: readonly {
    readonly markers?: boolean | undefined;
    readonly points: readonly { readonly time: number }[];
  }[],
  times: readonly number[],
): number | undefined {
  const lineTimes = new Set(
    series.filter((entry) => entry.markers !== true).flatMap((entry) => entry.points.map((point) => point.time)),
  );
  return times.findLast((time) => lineTimes.has(time)) ?? times[times.length - 1];
}

/**
 * The plot's rectangle as a clip path's rectangle, padded only above and to the right, where the marks on the plot's
 * edge (the latest point's dot, the top of a line) sit beyond it. Left and below it is exact: padding there would show a
 * zoomed history 10px past the axes until the move ends and the settled chart is cut at the plot.
 */
export function clipRect(
  plot: ChartGeometry["plot"],
  pad = 10,
): { x: number; y: number; width: number; height: number } {
  return { x: plot.left, y: plot.top - pad, width: plot.width + pad, height: plot.height + pad };
}
