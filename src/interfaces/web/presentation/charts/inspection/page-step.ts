/**
 * The observation a page key moves to: the one nearest `target` on the chosen side of `from`, never `from` itself.
 * Null when nothing lies that way.
 */
export function pageStep(times: readonly number[], from: number, direction: 1 | -1, target: number): number | null {
  const beyond = times.filter((time) => (direction === 1 ? time > from : time < from));
  return beyond.reduce<number | null>(
    (best, time) => (best === null || Math.abs(time - target) < Math.abs(best - target) ? time : best),
    null,
  );
}
