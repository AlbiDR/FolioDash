/**
 * How large each mark of a line chart is drawn, by the room its plot has. A mark's center is always the exact
 * observation; only its size around that center is a drawing choice (design/screens/sections.mjs, performanceChart). The
 * design's sizes reach to a mark's outer edge; SVG draws half of a stroke outside the radius, so each radius here is the
 * design's less half its stroke (charts.css).
 */

/** The newest statement's solid dot, which the one being read shares, and the smaller one on a chart of many lines. */
export const LATEST_RADIUS = 4.5 - 2 / 2;
export const LATEST_RADIUS_MANY = 3.5 - 1.5 / 2;
/** The soft disc around the dot being read. */
export const HALO_RADIUS = 8;
/** A checkpoint's diamond, from its center to a corner: at rest, and a step larger while it is read. */
export const CHECKPOINT_REACH = 6;
export const CHECKPOINT_READ_REACH = 7;

/** A plot narrower than this is a phone's, where the rings of a long history stand close together. */
const NARROW_PLOT = 360;
const RINGS = {
  close: { reach: 4, stroke: 1.75 },
  statement: { reach: 3.2, stroke: 1.25 },
  estimate: { reach: 2.7, stroke: 1.25 },
} as const;

/** Rings closer together than this, in units of the plot, would run into each other however small they are. */
export const RING_ROOM = 4.5;

/**
 * A point's hollow ring: a month's close a little larger than a statement, an estimate a little smaller, and all smaller
 * on a phone. Where each has only `room` units to itself it is made small enough to stay apart from the next.
 */
export function ringRadius(plotWidth: number, kind: keyof typeof RINGS, room = Infinity): number {
  const size = plotWidth < NARROW_PLOT ? 0.7 : 0.85;
  const { reach, stroke } = RINGS[kind];
  return Number((Math.min(reach * size, room * 0.44) - stroke / 2).toFixed(2));
}

/** A diamond centered on its observation, reaching `reach` from its center to each corner. */
export function diamond(point: { readonly x: number; readonly y: number }, reach: number): string {
  const { x, y } = point;
  return `M ${String(x)} ${String(y - reach)} L ${String(x + reach)} ${String(y)} L ${String(x)} ${String(y + reach)} L ${String(x - reach)} ${String(y)} Z`;
}
