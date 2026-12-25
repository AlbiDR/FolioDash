import { createMotion, type Motion, timingFrom } from "../animate";
import { type EdgePath, type Edges, type EdgeState, edgePaths, sampleEdges } from "./edge-paths";

/** One keyframe every so many milliseconds. Drawn as straight lines between them, not as one `linear()` curve: Safari's
 * engine hands plain keyframes to its compositor and a drawn curve not always. */
const STEP = 8;
/** How much of the track's color a long thumb takes, at most, and at how many times its own length. */
const THIN = 30;
const THINNEST = 6;

/** The two parts a flow draws: the thumb, and the words seen only where the thumb is. */
export interface FlowParts {
  readonly thumb: HTMLElement;
  readonly words: HTMLElement | null;
}

interface Live {
  readonly clock: Animation;
  readonly paths: readonly [EdgePath, EdgePath];
  readonly steps: readonly Edges[];
  readonly time: number;
}

export interface Flow {
  /** Where both edges are drawn now, or null while the thumb has no place. */
  drawn(): Edges | null;
  /** Puts the thumb there at once: on arrival, after a resize, for a remembered choice. */
  put(edges: Edges): void;
  /** Lets the thumb flow there. `own` is the length of the longest option, `walls` the outer edges of the first and last. */
  to(edges: Edges, own: number, walls: Edges): void;
  /** Ends the movement and forgets the place: the thumb is taken away, or nothing is chosen. The next place is an arrival. */
  stop(): void;
}

/**
 * The one movement of a chosen place along a track, for every "one of several" control. The front edge goes to the new
 * choice at once; the back edge holds the old one until the thumb lies over both, then lets go. Pressed midway, both
 * edges turn from where they are drawn, at the speed they have. Under reduced motion the thumb takes its place at once.
 *
 * Each edge is a property of its own, `left` and `right`, so an edge that stands still is a value that does not change, in
 * both directions. A translate with a width looks the same on paper and is not: Safari moves the translate apart from
 * the page and sets the width some frames later, and the far edge, the sum of the two, ran past the end of the track.
 */
export function createFlow(parts: FlowParts, landed: () => void, motion: Motion = createMotion()): Flow {
  const { thumb, words } = parts;
  let place: Edges | null = null;
  let live: Live | null = null;

  const far = (end: number): string => `calc(100% - ${String(end)}px)`;
  const thumbAt = ([start, end]: Edges) =>
    // style-allow layout-motion: Flow, the one exception UXC-12 names: the empty thumb lies out of the flow and moves nothing beside it
    ({ left: `${String(start)}px`, right: far(end) });
  const wordsAt = ([start, end]: Edges) => ({
    clipPath: `inset(var(--thumb-rim) ${far(end)} var(--thumb-rim) ${String(start)}px round var(--thumb-round))`,
  });
  /** A surface drawn long lies lower: it takes some of the track's color, so a long thumb is not a slab over the words. */
  const depthOf = ([start, end]: Edges, own: number): string => {
    const long = Math.min(1, Math.max(0, (end - start) / own - 1) / (THINNEST - 1));
    // The layers of --surface-rest, whose first one is the empty tint.
    return `inset 0 0 0 999px color-mix(in srgb, var(--thumb-thin) ${(THIN * long).toFixed(2)}%, transparent), inset 0 0 0 1px var(--edge-raised), var(--depth-row)`;
  };
  const rest = (edges: Edges): void => {
    place = edges;
    Object.assign(thumb.style, thumbAt(edges));
    if (words !== null) Object.assign(words.style, wordsAt(edges));
  };
  const end = (): void => {
    live = null;
    motion.stop(thumb);
    if (words !== null) motion.stop(words);
  };
  /** On the line between two keyframes, which is where the page draws it, with the speed the path has there. */
  const now = (from: Edges): [EdgeState, EdgeState] => {
    if (live === null) {
      return [
        [from[0], 0],
        [from[1], 0],
      ];
    }
    const { clock, paths, steps, time } = live;
    const at = Math.min(time, Number(clock.currentTime ?? 0));
    const along = (at / time) * (steps.length - 1);
    const index = Math.min(steps.length - 2, Math.floor(along));
    const edge = (which: 0 | 1): EdgeState => {
      const a = steps[index]?.[which] ?? from[which];
      const b = steps[index + 1]?.[which] ?? a;
      return [a + (b - a) * (along - index), at >= paths[which].time ? 0 : paths[which].at(at)[1]];
    };
    return [edge(0), edge(1)];
  };
  const put = (edges: Edges): void => {
    end();
    rest(edges);
    landed();
  };

  return {
    drawn() {
      if (place === null) return null;
      const [start, end] = now(place);
      return [start[0], end[0]];
    },
    put,
    to(goal, own, walls) {
      if (place === null) {
        put(goal);
        return;
      }
      const style = getComputedStyle(thumb);
      const times = {
        front: timingFrom(style, "--time-flow-front").duration,
        hold: timingFrom(style, "--time-flow-hold").duration,
        back: timingFrom(style, "--time-flow").duration,
      };
      const paths = edgePaths(now(place), goal, live !== null, times);
      const steps = sampleEdges(paths, goal, walls, STEP);
      const timing = {
        duration: Math.max(paths[0].time, paths[1].time),
        easing: "linear",
        fill: "backwards" as const,
      };
      // A new animation shows its first keyframe on the next frame. After a turn that is the place already drawn, so the thumb
      // would stand for a frame at full speed: a turn goes on from the moment its place was read.
      const turned = live?.clock.timeline?.currentTime ?? null;
      end();
      rest(goal);
      const clock = motion.play(
        thumb,
        steps.map((edges) => ({ ...thumbAt(edges), boxShadow: depthOf(edges, own) })),
        timing,
      );
      const wordsClock = words === null ? null : motion.play(words, steps.map(wordsAt), timing);
      if (turned !== null) {
        if (clock !== null) clock.startTime = turned;
        if (wordsClock !== null) wordsClock.startTime = turned;
      }
      if (clock === null) {
        landed();
        return;
      }
      const mine: Live = { clock, paths, steps, time: timing.duration };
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
