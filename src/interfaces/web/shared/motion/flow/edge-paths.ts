/** How a thumb's two edges travel from one choice to the next. Numbers only: nothing here reads or draws the page. */

/** Where an edge is, in pixels, and how fast it moves, in pixels per millisecond. */
export type EdgeState = readonly [place: number, speed: number];
/** The two edges of a thumb: its start and its end. */
export type Edges = readonly [start: number, end: number];

export interface EdgePath {
  readonly time: number;
  at(milliseconds: number): EdgeState;
}

export interface FlowTimes {
  /** How long the front edge takes to arrive. */
  readonly front: number;
  /** How long the back edge holds the old choice before it lets go. */
  readonly hold: number;
  /** How long the back edge takes from there. */
  readonly back: number;
}

/** A short way takes the same movement in less time, so a thumb always stretches by the same part of its way: the
 * shortest takes this part of the full times, and a way of FAR pixels or more takes all of them. */
const NEAR = 0.7;
const FAR = 300;
const DAMPING = 0.92;
/** Slower than this, in pixels per millisecond, an edge stands still. */
const STILL = 0.02;

/** The front edge: it sets off at once and arrives without a bounce anyone can see. */
function arrive(time: number, [place, speed]: EdgeState, goal: number): EdgePath {
  const pull = 6.2 / (DAMPING * time);
  const swing = pull * Math.sqrt(1 - DAMPING * DAMPING);
  const fade = DAMPING * pull;
  const from = place - goal;
  const lean = (speed + fade * from) / swing;
  return {
    time,
    at(t) {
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

/** The back edge: held, then let go. It starts from standstill without a jolt and arrives without a bounce. */
function release(hold: number, time: number, [place, speed]: EdgeState, goal: number): EdgePath {
  const pull = 12 / time;
  const a = place - goal;
  const b = speed + pull * a;
  const c = pull * b - (pull * pull * a) / 2;
  return {
    time: hold + time,
    at(at) {
      if (at < hold) return [place, 0];
      const t = at - hold;
      const left = Math.exp(-pull * t);
      const way = a + b * t + c * t * t;
      return [goal + way * left, (b + 2 * c * t - pull * way) * left];
    },
  };
}

/**
 * The two ways a thumb's edges go, from where they are drawn to `goal`. The front edge goes to the new choice at once; the
 * back edge holds the old one until the thumb lies over both, then lets go. Left and right are exact mirrors.
 *
 * From rest the back edge holds in full. Turned midway it holds only from standstill, and only as long as the front
 * still has a way to go: what already lies under the thumb needs no hold.
 */
export function edgePaths(
  from: readonly [EdgeState, EdgeState],
  goal: Edges,
  moving: boolean,
  times: FlowTimes,
): readonly [EdgePath, EdgePath] {
  const onward = goal[0] + goal[1] > from[0][0] + from[1][0];
  const [front, back] = onward ? [from[1], from[0]] : [from[0], from[1]];
  const [frontGoal, backGoal] = onward ? [goal[1], goal[0]] : [goal[0], goal[1]];
  const way = Math.max(Math.abs(frontGoal - front[0]), Math.abs(backGoal - back[0]));
  const pace = NEAR + (1 - NEAR) * Math.min(1, way / FAR);
  const ahead = Math.max(0, (frontGoal - front[0]) * (onward ? 1 : -1));
  const part = moving ? Math.min(1, ahead / Math.max(1, Math.abs(backGoal - back[0]))) : 1;
  const hold = Math.abs(back[1]) > STILL ? 0 : times.hold * pace * part;
  const leading = arrive(times.front * pace, front, frontGoal);
  const following = release(hold, times.back * pace, back, backGoal);
  return onward ? [following, leading] : [leading, following];
}

/** Both edges at equal steps of time, from where they start to exactly their goal. No edge passes the walls: a turn midway
 * may bring so much speed along that one would, by a fraction of a pixel, and nothing is drawn out there. */
export function sampleEdges(paths: readonly [EdgePath, EdgePath], goal: Edges, walls: Edges, step: number): Edges[] {
  const time = Math.max(paths[0].time, paths[1].time);
  const count = Math.ceil(time / step);
  const place = (edge: 0 | 1, at: number): number => {
    if (at >= paths[edge].time) return goal[edge];
    return Math.min(walls[1], Math.max(walls[0], paths[edge].at(at)[0]));
  };
  return Array.from({ length: count + 1 }, (_, index): Edges => {
    if (index === count) return goal;
    const at = (index / count) * time;
    return [place(0, at), place(1, at)];
  });
}
