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

/** A plot narrower than this is a phone's, where the dots of a long history stand close together. */
const NARROW_PLOT = 360;
/** How far each kind of dot reaches from its center to its outer edge, in the order they are drawn: the surest on top. */
const DOT_REACH = { estimate: 2.1, market: 2.5, statement: 2.9 } as const;
/** The edge of every dot, drawn half outside its radius, and the finer one on a chart of many lines. */
const DOT_EDGE = 1.25;
const DOT_EDGE_MANY = 1;
/** Dots on a chart of many lines keep the measure of its end dots to those of one line. */
const MANY_SIZE = 3.5 / 4.5;

/** How sure the value of a point is: an estimate, a published price, or a statement of the bank. */
export type DotKind = keyof typeof DOT_REACH;
export const DOT_KINDS = Object.keys(DOT_REACH) as readonly DotKind[];

export interface DotSize {
  /** The radius of its circle, in the middle of its edge. */
  readonly radius: number;
  /** How wide its edge is. */
  readonly edge: number;
}

/** The size of a point's dot: larger the surer its value is, and all smaller on a phone and on a chart of many lines. */
export function dotSize(plotWidth: number, kind: DotKind, many = false): DotSize {
  const size = (plotWidth < NARROW_PLOT ? 0.86 : 1) * (many ? MANY_SIZE : 1);
  const edge = many ? DOT_EDGE_MANY : DOT_EDGE;
  return { radius: Number((DOT_REACH[kind] * size - edge / 2).toFixed(2)), edge };
}

/** A diamond centered on its observation, reaching `reach` from its center to each corner. */
export function diamond(point: { readonly x: number; readonly y: number }, reach: number): string {
  const { x, y } = point;
  return `M ${String(x)} ${String(y - reach)} L ${String(x + reach)} ${String(y)} L ${String(x)} ${String(y + reach)} L ${String(x - reach)} ${String(y)} Z`;
}
