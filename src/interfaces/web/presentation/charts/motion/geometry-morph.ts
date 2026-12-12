import type { ChartGeometry } from "../line-chart-geometry";

/** A plain affine map between two drawings: x' = scaleX * x + translateX and y' = scaleY * y + translateY. */
export interface MorphTransform {
  readonly scaleX: number;
  readonly translateX: number;
  readonly scaleY: number;
  readonly translateY: number;
}

/** What a drawing shows: the bounds of its two axes and where its plot sits, in chart units. */
export interface ChartView {
  readonly time: readonly [number, number];
  readonly value: readonly [number, number];
  readonly plot: ChartGeometry["plot"];
}

const IDENTITY: MorphTransform = { scaleX: 1, translateX: 0, scaleY: 1, translateY: 0 };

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
 * The map that draws marks placed in `drawing` where `view` shows them. Both axes are linear, so the map is exact at
 * every point: the picture it gives is the chart drawn afresh in that view, only reached without redrawing it.
 */
export function mapTo(drawing: ChartView, view: ChartView): MorphTransform {
  const from = drawing.plot;
  const to = view.plot;
  const timeFrom = drawing.time[1] - drawing.time[0];
  const timeTo = view.time[1] - view.time[0];
  const valueFrom = drawing.value[1] - drawing.value[0];
  const valueTo = view.value[1] - view.value[0];
  const scaleX = (timeFrom / from.width) * (to.width / timeTo);
  const scaleY = (valueFrom / from.height) * (to.height / valueTo);
  return {
    scaleX,
    translateX: to.left + ((drawing.time[0] - view.time[0]) * to.width) / timeTo - from.left * scaleX,
    scaleY,
    translateY:
      to.top +
      to.height -
      ((drawing.value[0] - view.value[0]) * to.height) / valueTo -
      (from.top + from.height) * scaleY,
  };
}

/** The view in which `map` shows `drawing` with its plot at `plot`: the inverse of `mapTo` for that plot. */
export function viewFrom(drawing: ChartView, map: MorphTransform, plot: ChartGeometry["plot"]): ChartView {
  const timeSpan = ((drawing.time[1] - drawing.time[0]) / drawing.plot.width) * (plot.width / map.scaleX);
  const valueSpan = ((drawing.value[1] - drawing.value[0]) / drawing.plot.height) * (plot.height / map.scaleY);
  const timeStart =
    drawing.time[0] - ((map.translateX - plot.left + drawing.plot.left * map.scaleX) * timeSpan) / plot.width;
  const valueStart =
    drawing.value[0] -
    ((plot.top + plot.height - (drawing.plot.top + drawing.plot.height) * map.scaleY - map.translateY) * valueSpan) /
      plot.height;
  return { time: [timeStart, timeStart + timeSpan], value: [valueStart, valueStart + valueSpan], plot };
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
 * The view a camera shows at `progress` (0 to 1) on its way between two views. Each axis zooms about the one value both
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

/** The most views a camera is sampled at; each is one keyframe that every moving part of the chart shares. */
const MOST_VIEWS = 24;

/**
 * The views a camera passes through, evenly spaced in progress. A part placed by these views moves in a straight line
 * between two of them, as the browser draws it, so a bigger zoom gets more of them and a pan only its two ends.
 */
export function cameraViews(from: ChartView, to: ChartView): readonly ChartView[] {
  const zoom =
    Math.abs(Math.log((to.time[1] - to.time[0]) / (from.time[1] - from.time[0]))) +
    Math.abs(Math.log((to.value[1] - to.value[0]) / (from.value[1] - from.value[0])));
  const count = Math.min(MOST_VIEWS, 2 + Math.ceil(zoom * 4));
  return Array.from({ length: count }, (_, index) => viewAt(from, to, index / (count - 1)));
}

/** The map a part drawn in `drawing` has at `progress` along `views`, between two views as the browser draws it. */
export function mapAlong(views: readonly ChartView[], drawing: ChartView, progress: number): MorphTransform {
  const last = views.length - 1;
  if (last < 1) return views[0] === undefined ? IDENTITY : mapTo(drawing, views[0]);
  const at = Math.min(Math.max(progress, 0), 1) * last;
  const index = Math.min(last - 1, Math.floor(at));
  const share = at - index;
  const start = mapTo(drawing, views[index] ?? drawing);
  const end = mapTo(drawing, views[index + 1] ?? drawing);
  return {
    scaleX: between(start.scaleX, end.scaleX, share),
    translateX: between(start.translateX, end.translateX, share),
    scaleY: between(start.scaleY, end.scaleY, share),
    translateY: between(start.translateY, end.translateY, share),
  };
}

/** The plot's place at `progress` along `views`, between two views as the browser draws it. */
export function plotAlong(views: readonly ChartView[], progress: number): ChartGeometry["plot"] | null {
  const last = views.length - 1;
  const first = views[0];
  if (first === undefined) return null;
  if (last < 1) return first.plot;
  const at = Math.min(Math.max(progress, 0), 1) * last;
  const index = Math.min(last - 1, Math.floor(at));
  const share = at - index;
  const start = (views[index] ?? first).plot;
  const end = (views[index + 1] ?? first).plot;
  return {
    left: between(start.left, end.left, share),
    top: between(start.top, end.top, share),
    width: between(start.width, end.width, share),
    height: between(start.height, end.height, share),
  };
}

/**
 * The view on screen at `progress` along `views`: where a morph that is interrupted has got to, so the next one starts
 * there instead of jumping back to where the last one began.
 */
export function viewAlong(views: readonly ChartView[], drawing: ChartView, progress: number): ChartView | null {
  const plot = plotAlong(views, progress);
  return plot === null ? null : viewFrom(drawing, mapAlong(views, drawing, progress), plot);
}

/** True when the map moves nothing. */
export function isIdentity(map: MorphTransform): boolean {
  return (
    Math.abs(map.scaleX - 1) < 1e-9 &&
    Math.abs(map.scaleY - 1) < 1e-9 &&
    Math.abs(map.translateX) < 1e-6 &&
    Math.abs(map.translateY) < 1e-6
  );
}

/**
 * The transform that places the next geometry's drawing where the previous one
 * was. Animating it back to the identity morphs the lines between two sets of
 * axes. Both axes are linear, so the map is exact at its ends and between them;
 * the settled chart is the next geometry itself, unchanged. Returns null when
 * either chart is empty, the axes cannot be compared, or nothing would move.
 */
export function morphTransform(previous: ChartGeometry, next: ChartGeometry): MorphTransform | null {
  const from = viewOf(previous);
  const to = viewOf(next);
  if (from === null || to === null) return null;
  const map = mapTo(to, from);
  return isIdentity(map) ? null : map;
}
