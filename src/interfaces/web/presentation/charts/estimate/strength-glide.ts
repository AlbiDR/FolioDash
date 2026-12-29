import type { MorphTransform } from "../motion/geometry-morph";
import type { Span } from "../motion/line-shape";

/**
 * How firm a line is, day by day (line-strength.ts), while the camera moves. A period also sets which days are
 * points, and with them what is estimated, so the old strengths melt into the new ones along the way: read at the days
 * on screen at each moment, they never switch at once.
 */
export interface Strengths {
  readonly from: number;
  readonly to: number;
  readonly values: readonly number[];
}

/** The gradient a series' line takes its strength from. */
export const strengthOf = (root: Element): Element | null => root.querySelector(".chart-line-strength");

/** The strengths a gradient was drawn with, standing at `placed`. */
export function readStrengths(gradient: Element, placed?: MorphTransform): Strengths {
  const at = (name: string): number =>
    Number(gradient.getAttribute(name)) * (placed?.scaleX ?? 1) + (placed?.translateX ?? 0);
  return {
    from: at("x1"),
    to: at("x2"),
    values: [...gradient.children].map((stop) => Number(stop.getAttribute("stop-opacity"))),
  };
}

/** The strength at a place, the nearest side's beyond either end. */
export function strengthAt({ from, to, values }: Strengths, x: number): number {
  const last = values.length - 1;
  const at = to === from ? 0 : Math.max(0, Math.min(1, (x - from) / (to - from))) * last;
  const index = Math.min(Math.max(0, last - 1), Math.floor(at));
  const start = values[index] ?? 1;
  return start + ((values[index + 1] ?? start) - start) * (at - index);
}

/** The strengths across `view`, `share` of the way from the old ones to the new. */
export function strengthsBetween(old: Strengths, own: Strengths, share: number, [left, right]: Span): Strengths {
  const last = Math.max(1, own.values.length - 1);
  return {
    from: left,
    to: right,
    values: own.values.map((_value, index) => {
      const x = left + ((right - left) * index) / last;
      const start = strengthAt(old, x);
      return start + (strengthAt(own, x) - start) * share;
    }),
  };
}
