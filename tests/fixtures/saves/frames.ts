/** Reads something on the page in every frame while `act` takes its course, until `ms` have passed. */
export async function everyFrame<T>(ms: number, read: () => T, act: () => unknown): Promise<T[]> {
  const seen = [read()];
  void act();
  const end = performance.now() + ms;
  while (performance.now() < end) {
    await new Promise((done) => requestAnimationFrame(done));
    seen.push(read());
  }
  return seen;
}

/**
 * How many frames showed a size well between the first and the last: none, when it changed in one frame, or jumped and only
 * settled its last few pixels after that.
 */
export function between(sizes: readonly number[]): number {
  const from = sizes[0] ?? 0;
  const to = sizes.at(-1) ?? 0;
  const edge = Math.abs(to - from) * 0.15;
  return sizes.filter((size) => size > Math.min(from, to) + edge && size < Math.max(from, to) - edge).length;
}
