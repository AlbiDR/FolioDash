/**
 * A drawn line as a function of its place along the plot, which its shading is laid by. Every line a chart draws is a
 * chain of cubics whose control points sit at thirds (a straight segment is one too), so a piece of it is again exactly such a cubic.
 */
export interface LinePiece {
  readonly start: number;
  readonly end: number;
  /** The heights at the start, the two control points and the end. */
  readonly y: Heights;
}
type Heights = readonly [number, number, number, number];

/** The pieces in order along the plot. Where one ends before the next starts, the line is broken. */
export type LineShape = readonly LinePiece[];

/** How close two places are to be the same one, in chart units: well under the hundredth paths are written to. */
const SAME = 1e-3;

/** Reads the shape back from drawn paths (M, L, C and a closing Z). A vertical step has no width, so it is no piece. */
export function readShape(paths: readonly string[]): LineShape {
  const pieces: LinePiece[] = [];
  for (const path of paths) {
    let x = 0;
    let y = 0;
    for (const [, command, rest] of path.matchAll(/([MLC])([^MLCZ]*)/g)) {
      const numbers = (rest?.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
      const [toX = x, toY = y] = numbers.slice(-2);
      const third = (toY - y) / 3;
      const [c1 = y, c2 = toY] = command === "C" ? [numbers[1], numbers[3]] : [y + third, toY - third];
      if (command !== "M" && toX - x > SAME) pieces.push({ start: x, end: toX, y: [y, c1, c2, toY] });
      x = toX;
      y = toY;
    }
  }
  return pieces.toSorted((left, right) => left.start - right.start);
}
