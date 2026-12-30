/**
 * A monotone cubic through ordered points, with the tangents of d3's curveMonotoneX (Steffen, 1990): between two points
 * it never rises above the higher nor falls below the lower, so a rounded line cannot show a figure beyond the values it
 * joins. The same tangents draw the curve and read a value on it, so a point read along the line sits on the drawing.
 * The curve commutes with the chart's axis scaling, so it may be computed in data units and drawn in screen units.
 */
export interface CurvePoint {
  readonly x: number;
  readonly y: number;
}

const sign = (value: number): number => (value < 0 ? -1 : 1);

/** One tangent per point. Points must have strictly increasing x. */
function tangents(points: readonly CurvePoint[]): number[] {
  const count = points.length;
  const slopes = points.slice(1).map((point, index) => {
    const before = points[index] as CurvePoint;
    return (point.y - before.y) / (point.x - before.x);
  });
  if (count < 3) return points.map(() => slopes[0] ?? 0);
  const result = points.map((point, index) => {
    const before = points[index - 1];
    const after = points[index + 1];
    if (before === undefined || after === undefined) return 0;
    const left = slopes[index - 1] as number;
    const right = slopes[index] as number;
    const h0 = point.x - before.x;
    const h1 = after.x - point.x;
    const p = (left * h1 + right * h0) / (h0 + h1);
    return (sign(left) + sign(right)) * Math.min(Math.abs(left), Math.abs(right), 0.5 * Math.abs(p)) || 0;
  });
  const end = (slope: number, neighbour: number): number => (3 * slope - neighbour) / 2;
  result[0] = end(slopes[0] as number, result[1] as number);
  result[count - 1] = end(slopes[count - 2] as number, result[count - 2] as number);
  return result;
}

/** The curve as cubic segments: each starts at a point and ends at the next, with its two control points. */
export function monotoneSegments(
  points: readonly CurvePoint[],
): readonly { readonly from: CurvePoint; readonly c1: CurvePoint; readonly c2: CurvePoint; readonly to: CurvePoint }[] {
  const slope = tangents(points);
  return points.slice(1).map((to, index) => {
    const from = points[index] as CurvePoint;
    const third = (to.x - from.x) / 3;
    return {
      from,
      c1: { x: from.x + third, y: from.y + (slope[index] as number) * third },
      c2: { x: to.x - third, y: to.y - (slope[index + 1] as number) * third },
      to,
    };
  });
}

/**
 * Reads the curve's value at any x, or null outside the points. The curve is worked out once, at the first reading inside
 * it, so reading many days costs little. The control points sit at thirds, so x is linear in t.
 */
export function monotoneReader(points: readonly CurvePoint[]): (x: number) => number | null {
  const first = points[0]?.x ?? Infinity;
  const last = points.at(-1)?.x ?? -Infinity;
  let segments: ReturnType<typeof monotoneSegments> | null = null;
  /** The piece read last: days are mostly read one after another, so the next is there or just after it. */
  let at = 0;
  return (x) => {
    if (x < first || x > last) return null;
    segments ??= monotoneSegments(points);
    if (x < (segments[at]?.from.x ?? 0) || (at > 0 && x <= (segments[at - 1]?.to.x ?? 0))) at = 0;
    while (x > (segments[at]?.to.x ?? Infinity)) at += 1;
    const segment = segments[at];
    if (segment === undefined) return null;
    const t = (x - segment.from.x) / (segment.to.x - segment.from.x);
    const u = 1 - t;
    return (
      u * u * u * segment.from.y +
      3 * u * u * t * segment.c1.y +
      3 * u * t * t * segment.c2.y +
      t * t * t * segment.to.y
    );
  };
}

/** One reading of `monotoneReader`. */
export function monotoneValue(points: readonly CurvePoint[], x: number): number | null {
  return monotoneReader(points)(x);
}
