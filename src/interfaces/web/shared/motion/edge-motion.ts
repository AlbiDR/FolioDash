import { createMotion, type Motion } from "./animate";

/** One keyframe every so many milliseconds. Drawn as straight lines between them, not as one `linear()` curve: Safari's
 * engine hands plain keyframes to its compositor and a drawn curve not always. */
const STEP = 8;

/** Where an edge is, in pixels, and how fast it moves, in pixels per millisecond. */
export type EdgeState = readonly [place: number, speed: number];

/** The way one edge goes: how long it takes, and where the edge is at every moment of it. */
export interface EdgePath {
  readonly time: number;
  at(milliseconds: number): EdgeState;
}

/** One value for each edge of a surface, in the order of its places. */
type PerEdge<Places extends readonly number[], Value> = { readonly [Edge in keyof Places]: Value };

/** One element that is drawn from the edges. */
export interface EdgePart<Places extends readonly number[]> {
  readonly element: HTMLElement;
  /** Its style with the edges there, on the way and at rest. */
  at(places: Places): Readonly<Record<string, string>>;
  /** What it shows besides, on the way only. */
  passing?(places: Places): Readonly<Record<string, string>>;
}

export interface EdgeMotion<Places extends readonly number[]> {
  /** Where each edge is drawn now and how fast it moves, or null while the surface has no place. */
  now(): PerEdge<Places, EdgeState> | null;
  /** Whether the edges are on their way. */
  moving(): boolean;
  /** Puts the edges there at once. */
  put(places: Places): void;
  /** Sends each edge along its own path to `goal`. A path starts where its edge is now, at the speed it has now. */
  to(goal: Places, paths: PerEdge<Places, EdgePath>): void;
  /** Ends the movement and forgets the place, for a surface that is taken away. */
  stop(): void;
}

function perEdge<Places extends readonly number[], Value>(
  places: Places,
  value: (place: number, edge: number) => Value,
): PerEdge<Places, Value> {
  return places.map(value) as unknown as PerEdge<Places, Value>;
}

/** Every edge at equal steps of time, from where it starts to exactly its goal. */
export function sampleEdges<Places extends readonly number[]>(
  paths: PerEdge<Places, EdgePath>,
  goal: Places,
  step: number,
): Places[] {
  const time = Math.max(...paths.map((path) => path.time));
  const count = Math.ceil(time / step);
  return Array.from({ length: count + 1 }, (_, index) => {
    if (index === count) return goal;
    const at = (index / count) * time;
    return perEdge(goal, (end, edge) => {
      const path = paths[edge];
      return path === undefined || at >= path.time ? end : path.at(at)[0];
    }) as unknown as Places;
  });
}

interface Live<Places extends readonly number[]> {
  readonly clock: Animation;
  readonly paths: PerEdge<Places, EdgePath>;
  readonly steps: readonly Places[];
  readonly time: number;
}

/**
 * Moves the edges of a surface, each on a path of its own. Which way an edge goes and how long it takes is the caller's
 * rule (flow/edge-paths.ts is one), and so is what a place means and how it is drawn. This part keeps the clock: it plays
 * the paths, knows at any moment where the edges are drawn, and lets a movement turn midway without a jump or a stop.
 * `landed` is called when the edges are at rest, also when they were put there. Under reduced motion they are put there.
 */
export function createEdgeMotion<Places extends readonly number[]>(
  parts: readonly EdgePart<Places>[],
  landed: () => void,
  motion: Motion = createMotion(),
): EdgeMotion<Places> {
  let place: Places | null = null;
  let live: Live<Places> | null = null;

  const rest = (places: Places): void => {
    place = places;
    for (const part of parts) Object.assign(part.element.style, part.at(places));
  };
  const end = (): void => {
    live = null;
    for (const part of parts) motion.stop(part.element);
  };

  return {
    /** On the line between two keyframes, which is where the page draws it, with the speed the path has there. */
    now() {
      if (place === null) return null;
      if (live === null) return perEdge(place, (at): EdgeState => [at, 0]);
      const { clock, paths, steps, time } = live;
      const at = Math.min(time, Number(clock.currentTime ?? 0));
      const along = (at / time) * (steps.length - 1);
      const index = Math.min(steps.length - 2, Math.floor(along));
      return perEdge(place, (goal, edge): EdgeState => {
        const a = steps[index]?.[edge] ?? goal;
        const b = steps[index + 1]?.[edge] ?? a;
        const path = paths[edge];
        return [a + (b - a) * (along - index), path === undefined || at >= path.time ? 0 : path.at(at)[1]];
      });
    },
    moving: () => live !== null,
    put(places) {
      end();
      rest(places);
      landed();
    },
    to(goal, paths) {
      const steps = sampleEdges(paths, goal, STEP);
      const time = Math.max(...paths.map((path) => path.time));
      const timing = { duration: time, easing: "linear", fill: "backwards" as const };
      // A new animation shows its first keyframe on the next frame. After a turn that is the place already drawn, so the
      // edges would stand for a frame at full speed: a turn goes on from the moment its place was read.
      const turned = live?.clock.timeline?.currentTime ?? null;
      end();
      rest(goal);
      const clocks = parts.map((part) => {
        const frames = steps.map((places) => ({ ...part.at(places), ...part.passing?.(places) }));
        const clock = motion.play(part.element, frames, timing);
        if (clock !== null && turned !== null) clock.startTime = turned;
        return clock;
      });
      const clock = clocks[0] ?? null;
      if (clock === null) {
        landed();
        return;
      }
      const mine: Live<Places> = { clock, paths, steps, time };
      live = mine;
      clock.finished.then(
        () => {
          if (live !== mine) return;
          live = null;
          landed();
        },
        () => undefined,
      );
    },
    stop() {
      end();
      place = null;
    },
  };
}
