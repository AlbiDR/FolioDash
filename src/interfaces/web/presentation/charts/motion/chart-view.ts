import type { ChartGeometry } from "../line-chart-geometry";

/** What a drawing shows: the bounds of its two axes and where its plot sits, in chart units. */
export interface ChartView {
  readonly time: readonly [number, number];
  readonly value: readonly [number, number];
  readonly plot: ChartGeometry["plot"];
}

/** Where a time and a value stand in a view. */
export interface Placed {
  readonly x: (time: number) => number;
  readonly y: (value: number) => number;
}

export function placedIn(view: ChartView): Placed {
  const { plot } = view;
  const across = plot.width / (view.time[1] - view.time[0]);
  const up = plot.height / (view.value[1] - view.value[0]);
  return {
    x: (time) => plot.left + (time - view.time[0]) * across,
    y: (value) => plot.top + plot.height - (value - view.value[0]) * up,
  };
}

/** The view a chart was drawn in; null when it is empty or an axis or the plot has no extent. */
export function viewOf(geometry: ChartGeometry): ChartView | null {
  const domain = geometry.domain;
  if (geometry.empty || domain === null) return null;
  const { plot } = geometry;
  const flat = domain.time[1] - domain.time[0] <= 0 || domain.value[1] - domain.value[0] <= 0;
  if (flat || plot.width <= 0 || plot.height <= 0) return null;
  return { time: domain.time, value: domain.value, plot };
}

/**
 * How far a bound has travelled at `progress` of a zoom whose span changes by `ratio`. The span changes by the same
 * factor in every equal step, so a month that opens onto ten years moves as steadily as ten years closing onto a month;
 * straight shares make the short end of either race through most of its change at once. A pan, ratio one, is straight.
 */
export function zoomShare(ratio: number, progress: number): number {
  if (!(ratio > 0) || Math.abs(ratio - 1) < 1e-9) return progress;
  return (Math.pow(ratio, progress) - 1) / (ratio - 1);
}

function between(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

/**
 * The view on screen at `progress` (0 to 1) on its way between two views. Each axis zooms about the one value both
 * views place alike, which for two periods that end on the same day is that day, at a steady rate on a log scale; the
 * plot itself moves in a straight line. Every view on the way draws the data exactly, so nothing is invented between.
 */
export function viewAt(from: ChartView, to: ChartView, progress: number): ChartView {
  const time = zoomShare((to.time[1] - to.time[0]) / (from.time[1] - from.time[0]), progress);
  const value = zoomShare((to.value[1] - to.value[0]) / (from.value[1] - from.value[0]), progress);
  return {
    time: [between(from.time[0], to.time[0], time), between(from.time[1], to.time[1], time)],
    value: [between(from.value[0], to.value[0], value), between(from.value[1], to.value[1], value)],
    plot: {
      left: between(from.plot.left, to.plot.left, progress),
      top: between(from.plot.top, to.plot.top, progress),
      width: between(from.plot.width, to.plot.width, progress),
      height: between(from.plot.height, to.plot.height, progress),
    },
  };
}

/** A zoom up to this many times takes the usual time. */
const SHORT_ZOOM = 4;
/** The most a long zoom adds to the usual time, as a share of it. */
const MOST_LONGER = 0.55;

/**
 * How many times the usual time a change of period takes. A month that opens onto years passes far more on its way than
 * one that opens onto a quarter, so it is given a little longer, and every frame moves it less (owner, 2026-12-31).
 */
export function zoomTime(from: ChartView, to: ChartView): number {
  const zoom = Math.abs(Math.log((to.time[1] - to.time[0]) / (from.time[1] - from.time[0])));
  return 1 + Math.min(MOST_LONGER, Math.max(0, zoom - Math.log(SHORT_ZOOM)) * 0.25);
}
