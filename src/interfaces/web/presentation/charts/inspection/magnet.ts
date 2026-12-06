/**
 * A gentle pull of the pointer toward recorded observations while it explores the days between them.
 *
 * The reach grows with pointer speed: a slow pointer is reading closely and is barely moved, a quick one that passes near
 * a statement lands on it. Within the reach the pull fades with distance, so it is strongest beside a statement and
 * vanishes at the edge. `followPointer` keeps the reading moving with the pointer: a change of speed never sends it
 * back the way the pointer came. Positions are chart units (the drawing's own x), speed is chart units per millisecond.
 */

/** Below this speed the pointer is reading, and the reach stays at its minimum. */
const SLOW = 0.05;
/** At and above this speed the reach is at its maximum. */
const FAST = 1.2;
const REACH_MIN = 3;
const REACH_MAX = 10;
/** The inner share of the reach in which the pointer lands on the statement; outside it the pull only leans. */
const LAND = 0.45;

function smoothstep(low: number, high: number, value: number): number {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
}

/** The reach of the pull at a pointer speed, in chart units. */
export function magnetReach(speed: number): number {
  return REACH_MIN + (REACH_MAX - REACH_MIN) * smoothstep(SLOW, FAST, Number.isFinite(speed) ? Math.abs(speed) : 0);
}

/**
 * Where the pointer reads after the pull. `targets` are the x positions of recorded observations, in ascending order.
 * `landed` is the index of the observation the pointer lands on, or null when it stays between observations.
 */
export function magnetX(
  x: number,
  targets: readonly number[],
  speed: number,
): { readonly x: number; readonly landed: number | null } {
  if (!Number.isFinite(x) || targets.length === 0) return { x, landed: null };
  let low = 0;
  let high = targets.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((targets[middle] ?? Infinity) < x) low = middle + 1;
    else high = middle;
  }
  const after = targets[low];
  const before = targets[low - 1];
  const index =
    before === undefined || (after !== undefined && Math.abs(after - x) < Math.abs(x - before)) ? low : low - 1;
  const target = targets[index];
  if (target === undefined) return { x, landed: null };
  const distance = Math.abs(target - x);
  const reach = magnetReach(speed);
  const land = reach * LAND;
  if (distance <= land) return { x: target, landed: index };
  if (distance >= reach) return { x, landed: null };
  // Continuous with landing at the inner edge, and nothing at the outer one.
  const pull = ((reach - distance) / (reach - land)) ** 2;
  return { x: x + (target - x) * pull, landed: null };
}

/** Pointer speed smoothed over recent moves, so one jittery event neither grabs nor releases the pointer. */
export function nextSpeed(
  previous: { readonly x: number; readonly at: number; readonly speed: number } | null,
  x: number,
  at: number,
): number {
  if (previous === null) return 0;
  const elapsed = at - previous.at;
  if (!(elapsed > 0) || elapsed > 250) return 0;
  const instant = Math.abs(x - previous.x) / elapsed;
  return previous.speed + (instant - previous.speed) * 0.35;
}

/**
 * The reading after a pointer move: the pulled position, held where it was rather than moved against the pointer's
 * direction. As a quick pointer slows the reach shrinks, and without this hold the reading would jump back off a
 * statement it had landed on. A pointer that does not move keeps its reading.
 */
export function followPointer(
  previous: { readonly x: number; readonly reading: number } | null,
  x: number,
  pulled: number,
): number {
  if (previous === null) return pulled;
  if (x > previous.x) return Math.max(previous.reading, pulled);
  if (x < previous.x) return Math.min(previous.reading, pulled);
  return previous.reading;
}
