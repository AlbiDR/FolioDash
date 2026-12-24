import type { PlottedSeries } from "../line-chart-geometry";
import { isValueLine } from "../line-chart-layout";

interface Position {
  readonly x: number;
  readonly y: number;
}

/** How far `at` is from the straight stretch between two points. */
function distanceTo(at: Position, from: Position, to: Position): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const along = length === 0 ? 0 : Math.min(1, Math.max(0, ((at.x - from.x) * dx + (at.y - from.y) * dy) / length));
  return Math.hypot(at.x - (from.x + along * dx), at.y - (from.y + along * dy));
}

/**
 * The value line nearest the pointer at `time`, or null when no line has a value there. The distance is measured to the
 * stretches on either side of the line's point, so the steep fall of a sale is as easy to point at as a level line. Of
 * two lines as near, it is the one drawn on top.
 */
export function nearestLine(
  series: readonly PlottedSeries[],
  times: readonly number[],
  time: number,
  pointer: Position,
): string | null {
  const position = times.indexOf(time);
  const before = times[position - 1];
  const after = times[position + 1];
  let nearest: string | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const entry of series) {
    const point = isValueLine(entry) ? entry.points.find((candidate) => candidate.time === time) : undefined;
    if (point === undefined) continue;
    // A neighbor further away than the chart's next date is across a gap, where no line is drawn.
    const beside = entry.points.filter((candidate) => candidate.time === before || candidate.time === after);
    const away = Math.min(...[point, ...beside].map((other) => distanceTo(pointer, point, other)));
    if (away > distance) continue;
    distance = away;
    nearest = entry.id;
  }
  return nearest;
}
