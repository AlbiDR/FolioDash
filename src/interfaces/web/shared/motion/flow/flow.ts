import { timingFrom } from "../animate";
import { createEdgeMotion, type EdgePart } from "../edge-motion";
import { type Edges, edgePaths } from "./edge-paths";

/** How much of the track's color a long thumb takes, at most, and at how many times its own length. */
const THIN = 30;
const THINNEST = 6;

/** The two parts a flow draws: the thumb, and the words seen only where the thumb is. */
export interface FlowParts {
  readonly thumb: HTMLElement;
  readonly words: HTMLElement | null;
}

export interface Flow {
  /** Where both edges are drawn now, or null while the thumb has no place. */
  drawn(): Edges | null;
  /** Puts the thumb there at once: on arrival, after a resize, for a remembered choice. */
  put(edges: Edges): void;
  /** Lets the thumb flow there. `own` is the length of the longest option, `walls` the outer edges of the first and last,
   * `width` the track's, inside its own edge. */
  to(edges: Edges, own: number, walls: Edges, width: number): void;
  /** Ends the movement and forgets the place: the thumb is taken away, or nothing is chosen. The next place is an arrival. */
  stop(): void;
}

/** The far edge from the far side: at rest a part of the track, so it holds at any width; on the way a plain length. Safari
 * applies the page zoom twice to the pixels of a sum while it is animated, and at 75% the edge ran to another option. */
const far = (end: number, width?: number): string =>
  width === undefined ? `calc(100% - ${String(end)}px)` : `${(width - end).toFixed(2)}px`;
const cut = (start: number, right: string): string =>
  `inset(var(--thumb-rim) ${right} var(--thumb-rim) ${String(start)}px round var(--thumb-round))`;

/** A surface drawn long lies lower: it takes some of the track's color, so a long thumb is not a slab over the words. */
function depthOf([start, end]: Edges, own: number): string {
  const long = Math.min(1, Math.max(0, (end - start) / own - 1) / (THINNEST - 1));
  // The layers of --surface-rest, whose first one is the empty tint.
  return `inset 0 0 0 999px color-mix(in srgb, var(--thumb-thin) ${(THIN * long).toFixed(2)}%, transparent), inset 0 0 0 1px var(--edge-raised), var(--depth-row)`;
}

/**
 * The one movement of a chosen place along a track, for every "one of several" control. The front edge goes to the new
 * choice at once; the back edge holds the old one until the thumb lies over both, then lets go (edge-paths.ts). Pressed
 * midway, both edges turn from where they are drawn, at the speed they have. Under reduced motion the thumb takes its
 * place at once.
 *
 * Each edge is a property of its own, `left` and `right`, so an edge that stands still is a value that does not change, in
 * both directions. A translate with a width looks the same on paper and is not: Safari moves the translate apart from
 * the page and sets the width some frames later, and the far edge, the sum of the two, ran past the end of the track.
 */
export function createFlow({ thumb, words }: FlowParts, landed: () => void): Flow {
  /** The length of the longest option, against which a long thumb is measured. */
  let longest = 1;
  let across = 0;
  const parts: EdgePart<Edges>[] = [
    {
      element: thumb,
      at: ([start, end]) =>
        // style-allow layout-motion: Flow, the one exception UXC-12 names: the empty thumb lies out of the flow and moves nothing beside it
        ({ left: `${String(start)}px`, right: far(end) }),
      passing: (edges) =>
        // style-allow layout-motion: Flow, as above
        ({ right: far(edges[1], across), boxShadow: depthOf(edges, longest) }),
    },
  ];
  if (words !== null) {
    parts.push({
      element: words,
      at: ([start, end]) => ({ clipPath: cut(start, far(end)) }),
      passing: ([start, end]) => ({ clipPath: cut(start, far(end, across)) }),
    });
  }
  const edges = createEdgeMotion(parts, landed);

  return {
    drawn() {
      const now = edges.now();
      return now === null ? null : [now[0][0], now[1][0]];
    },
    put(goal) {
      edges.put(goal);
    },
    to(goal, own, walls, width) {
      const from = edges.now();
      if (from === null) {
        edges.put(goal);
        return;
      }
      longest = own;
      across = width;
      const style = getComputedStyle(thumb);
      const times = {
        front: timingFrom(style, "--time-flow-front").duration,
        hold: timingFrom(style, "--time-flow-hold").duration,
        back: timingFrom(style, "--time-flow").duration,
      };
      edges.to(goal, edgePaths(from, goal, walls, edges.moving(), times));
    },
    stop() {
      edges.stop();
    },
  };
}
