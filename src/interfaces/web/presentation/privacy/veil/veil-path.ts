/** Where an amount stands between its figure and its mask, and how it gets there. Numbers only: nothing here reads the page. */

/** How far the way is (0 the figure, 1 the mask) and how fast it goes, in parts of the way per millisecond. */
export type VeilState = readonly [part: number, speed: number];

export interface VeilPath {
  /** The whole length in milliseconds, the wait at the start included. */
  readonly time: number;
  at(milliseconds: number): VeilState;
}

/** The way arrives without a bounce, as anything that travels does (the `body` curve of the motion language). */
const DAMPING = 0.92;
/** One point of the drawn curve every so many milliseconds. */
const STEP = 12;

/** From `from` to `goal` (0 or 1), after `wait` milliseconds of standing still. A turn midway passes its own speed on. */
export function veilPath([part, speed]: VeilState, goal: 0 | 1, time: number, wait = 0): VeilPath {
  const pull = 6.2 / (DAMPING * time);
  const swing = pull * Math.sqrt(1 - DAMPING * DAMPING);
  const fade = DAMPING * pull;
  const from = part - goal;
  const lean = (speed + fade * from) / swing;
  return {
    time: wait + time,
    at(at) {
      if (at < wait) return [part, 0];
      const t = Math.min(at - wait, time);
      const left = Math.exp(-fade * t);
      const c = Math.cos(swing * t);
      const s = Math.sin(swing * t);
      return [
        goal + left * (from * c + lean * s),
        left * ((lean * swing - fade * from) * c - (from * swing + fade * lean) * s),
      ];
    },
  };
}

/** The state of `path` when it passes `part` on its way up to the mask. */
export function passing(path: VeilPath, part: number): VeilState {
  let early = 0;
  let late = path.time;
  for (let turn = 0; turn < 30; turn += 1) {
    const middle = (early + late) / 2;
    if (path.at(middle)[0] < part) early = middle;
    else late = middle;
  }
  return path.at(late);
}

/** When `path`, on its way up to the mask, is past `part` for good. */
export function pastFrom(path: VeilPath, part: number): number {
  let time = path.time;
  while (time > STEP && path.at(time - STEP)[0] >= part) time -= STEP;
  return time;
}

/** The path as the easing of an animation whose keyframes are placed by part of the way. It ends exactly at its goal, or
 * before it where the path is at `until`. */
export function veilEasing(path: VeilPath, goal: 0 | 1, until = path.time): string {
  const count = Math.max(until < path.time ? 1 : 24, Math.ceil(until / STEP));
  const points = Array.from({ length: count + 1 }, (_, index) =>
    index === count && until === path.time ? goal : Number(path.at((index / count) * until)[0].toFixed(4)),
  );
  return `linear(${points.join(",")})`;
}
