/** One recorded statement of a change: its time and the change so far, in cents. */
export interface TrailInput {
  readonly time: number;
  readonly value: number;
}

/** The drawing area the trail is laid out in, in the plot's own units with y growing downward. */
export interface TrailFrame {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** A square of 0 to 100 on both axes. */
const UNIT: TrailFrame = { left: 0, right: 100, top: 0, bottom: 100 };

/** A point placed in the trail's frame. */
export interface TrailPoint {
  readonly x: number;
  readonly y: number;
  readonly value: number;
}

export interface TrailGeometry {
  readonly points: readonly TrailPoint[];
  /** Where a change of zero sits, measured down from the top. */
  readonly zeroY: number;
  readonly line: string;
  /** The region between the line and zero, closed along the zero line. */
  readonly area: string;
  /** Where the target date sits when it differs from the opening statement, or null. */
  readonly targetX: number | null;
}

const round = (value: number): number => Math.round(value * 100) / 100;

/**
 * Lays out a change exactly: x is proportional to time, so uneven statements stay uneven, and y is proportional to the
 * change with zero always inside the range, so the line starts on the zero line and ends on the figure. Points are
 * joined by straight segments: nothing between two statements is drawn as if it were recorded. Returns null when there
 * is no span to draw.
 */
export function trailGeometry(
  inputs: readonly TrailInput[],
  target: number | null = null,
  frame: TrailFrame = UNIT,
): TrailGeometry | null {
  const first = inputs[0];
  const last = inputs.at(-1);
  if (first === undefined || last === undefined || inputs.length < 2) return null;
  const start = target === null ? first.time : Math.min(target, first.time);
  const span = last.time - start;
  if (span <= 0) return null;
  const values = inputs.map((input) => input.value);
  // A change that never moved sits on a zero line in the middle.
  const flat = values.every((value) => value === 0);
  const low = flat ? -1 : Math.min(0, ...values);
  const high = flat ? 1 : Math.max(0, ...values);
  const range = high - low;
  const x = (time: number): number => round(frame.left + ((time - start) / span) * (frame.right - frame.left));
  const y = (value: number): number => round(frame.top + ((high - value) / range) * (frame.bottom - frame.top));
  const points = inputs.map((input) => ({ x: x(input.time), y: y(input.value), value: input.value }));
  const zeroY = y(0);
  const line = points.map((point, index) => `${index === 0 ? "M" : "L"}${String(point.x)},${String(point.y)}`).join("");
  const opening = points[0];
  const closing = points.at(-1);
  const area =
    opening === undefined || closing === undefined
      ? ""
      : `${line}L${String(closing.x)},${String(zeroY)}L${String(opening.x)},${String(zeroY)}Z`;
  return {
    points,
    zeroY,
    line,
    area,
    targetX: target === null || target === first.time ? null : x(target),
  };
}

/** The statement nearest to a horizontal position, so a pointer always lands on a recorded value. */
export function nearestPoint(points: readonly TrailPoint[], x: number): number {
  let best = 0;
  let distance = Infinity;
  points.forEach((point, index) => {
    const gap = Math.abs(point.x - x);
    if (gap < distance) {
      distance = gap;
      best = index;
    }
  });
  return best;
}
