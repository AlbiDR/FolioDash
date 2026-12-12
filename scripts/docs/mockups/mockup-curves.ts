// Line charts in absolute page coordinates: a monotone curve through the statements, with a hollow ring on each.

import { round1 } from "./portfolio-mockup-data.ts";
import { type Svg } from "./mockup-svg.ts";

/** A monotone cubic through the points (d3's curveMonotoneX): it never overshoots a statement. */
export function monotonePath(points: readonly (readonly [number, number])[]): string {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const at = (values: readonly number[], index: number): number => values[index] ?? 0;
  const count = points.length;
  const width = Array.from({ length: count - 1 }, (_, i) => at(xs, i + 1) - at(xs, i));
  const slope = width.map((w, i) => (at(ys, i + 1) - at(ys, i)) / w);
  const tangent = [
    at(slope, 0),
    ...Array.from({ length: count - 2 }, (_, k) => {
      const i = k + 1;
      const before = at(slope, i - 1);
      const after = at(slope, i);
      if (before * after <= 0) return 0;
      const wb = at(width, i - 1);
      const wa = at(width, i);
      return (3 * (wb + wa)) / ((2 * wa + wb) / before + (wa + 2 * wb) / after);
    }),
    at(slope, count - 2),
  ];
  let d = `M${String(at(xs, 0))},${String(at(ys, 0))}`;
  for (let i = 0; i < count - 1; i++) {
    const w = at(width, i);
    const c1x = (at(xs, i) + w / 3).toFixed(1);
    const c1y = (at(ys, i) + (at(tangent, i) * w) / 3).toFixed(1);
    const c2x = (at(xs, i + 1) - w / 3).toFixed(1);
    const c2y = (at(ys, i + 1) - (at(tangent, i + 1) * w) / 3).toFixed(1);
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${String(at(xs, i + 1))},${String(at(ys, i + 1))}`;
  }
  return d;
}

/** A statement mark: hollow, in the line colour, so the line reads through it. */
export function statementRing(svg: Svg, x: number, y: number, colour: string): void {
  svg.circle(x, y, 7.5, { fill: "#1a1b1f", stroke: colour, width: 3.5 });
}

/** A value line with a ring on every statement except, when asked, the last (an end dot replaces it). */
export function valueLine(
  svg: Svg,
  points: readonly (readonly [number, number])[],
  colour: string,
  skipLast: boolean,
): void {
  svg.path(monotonePath(points), { stroke: colour, width: 5.5 });
  for (const [x, y] of skipLast ? points.slice(0, -1) : points) statementRing(svg, x, y, colour);
}

/** Month `index` after Jul 2025 on the x axis every chart shares. */
export const monthX = (index: number): number => round1(205.5 + 46.17 * index);
