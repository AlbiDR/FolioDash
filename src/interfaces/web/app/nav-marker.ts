import { timingFrom } from "../shared/motion/animate";
import type { EdgePath, EdgeState } from "../shared/motion/edge-motion";
import { type Edges, edgePaths } from "../shared/motion/flow/edge-paths";
import { advanceElapsed } from "../shared/motion/frame-clock";
import { onReducedMotionChange, prefersReducedMotion } from "../shared/motion/reduced-motion";

/** The marker's place in the list: its edges along the way it travels, and the two that stay where they are. */
interface Place {
  /** The way it travels: down the sidebar, or along the phone's bar. */
  readonly down: boolean;
  readonly along: Edges;
  readonly across: Edges;
  /** How large the list is, from whose edges the marker keeps its distance. */
  readonly list: { readonly width: number; readonly height: number };
}

interface Way {
  readonly paths: readonly [EdgePath, EdgePath];
  readonly goal: Place;
  elapsed: number;
  drawnAt: number | null;
}

/**
 * The marker of the page in the phone's bar and in the sidebar. It flows as every chosen place does: the front edge sets
 * off at once, the back edge holds the page you leave until the marker lies over both, then lets go. It keeps its own
 * times (`--time-place`), so it lands with the page, which is the subject here. Pressed again on the way, both edges turn
 * from where they are drawn at the speed they have, also toward a third page.
 *
 * It counts drawn frames and does not use the edge animator (shared/motion/edge-motion.ts), whose clock is the browser's: a
 * page change may hold back drawing for hundreds of milliseconds while it takes its pictures, and the marker would spend
 * its whole way unseen (FD-029).
 */
export interface NavMarker {
  /** Brings the marker to the item. `still`: at once. Returns the way to stop looking after it. */
  to(item: HTMLElement, still: boolean): () => void;
}

export function createNavMarker(marker: HTMLElement, list: HTMLElement): NavMarker {
  let place: Place | null = null;
  let way: Way | null = null;
  let frame = 0;

  /** Where the item lies, and the outer edges of the first and the last one: the marker is never drawn beyond them. */
  const read = (item: HTMLElement): { readonly goal: Place; readonly walls: Edges } => {
    const zero = list.getBoundingClientRect();
    /** The item as it lies at rest: the press that chose it has shrunk it about its middle, and its row keeps its width. */
    const edges = (link: Element): readonly [Edges, Edges] => {
      const box = link.getBoundingClientRect();
      const width = link.parentElement?.getBoundingClientRect().width ?? box.width;
      const height = box.width > 0 ? (box.height * width) / box.width : box.height;
      const [x, y] = [(box.left + box.right) / 2 - zero.left, (box.top + box.bottom) / 2 - zero.top];
      return [
        [x - width / 2, x + width / 2],
        [y - height / 2, y + height / 2],
      ];
    };
    const [x, y] = edges(item);
    const items = [...list.querySelectorAll(".nav-link")].map(edges);
    const [first, last] = [items[0] ?? [x, y], items.at(-1) ?? [x, y]];
    const down = Math.abs(last[1][0] - first[1][0]) > Math.abs(last[0][0] - first[0][0]);
    const [start, end] = down ? [first[1], last[1]] : [first[0], last[0]];
    const size = { width: zero.width, height: zero.height };
    return {
      goal: down ? { down, along: y, across: x, list: size } : { down, along: x, across: y, list: size },
      walls: [Math.min(start[0], end[0]), Math.max(start[1], end[1])],
    };
  };
  const draw = (at: Place): void => {
    place = at;
    const { down, along, across } = at;
    const [x, y] = down ? [across, along] : [along, across];
    const insets = [y[0], at.list.width - x[1], at.list.height - y[1], x[0]];
    marker.style.inset = insets.map((edge) => `${edge.toFixed(3)}px`).join(" ");
  };
  const stop = (): void => {
    cancelAnimationFrame(frame);
    way = null;
  };
  /** Where both edges are drawn and how fast they move there. */
  const now = (from: Place): readonly [EdgeState, EdgeState] => {
    const edge = (which: 0 | 1): EdgeState => {
      const path = way?.paths[which];
      return [
        from.along[which],
        way === null || path === undefined || way.elapsed >= path.time ? 0 : path.at(way.elapsed)[1],
      ];
    };
    return [edge(0), edge(1)];
  };
  const step = (time: number): void => {
    if (way === null) return;
    const { paths, goal } = way;
    way.elapsed = advanceElapsed(way.elapsed, way.drawnAt, time);
    way.drawnAt = time;
    const elapsed = way.elapsed;
    const edge = (which: 0 | 1): number =>
      elapsed >= paths[which].time ? goal.along[which] : paths[which].at(elapsed)[0];
    draw({ ...goal, along: [edge(0), edge(1)] });
    if (elapsed >= Math.max(paths[0].time, paths[1].time)) way = null;
    else frame = requestAnimationFrame(step);
  };
  const flow = (from: Place, goal: Place, walls: Edges): void => {
    const style = getComputedStyle(marker);
    const time = (name: string): number => timingFrom(style, name).duration;
    const times = { front: time("--time-place-front"), hold: time("--time-place-hold"), back: time("--time-place") };
    const paths = edgePaths(now(from), goal.along, walls, way !== null, times);
    // A turn goes on from the frame its place was drawn in, so the marker does not stand for one at full speed.
    const drawnAt = way?.drawnAt ?? null;
    cancelAnimationFrame(frame);
    way = { paths, goal, elapsed: 0, drawnAt };
    frame = requestAnimationFrame(step);
  };

  return {
    to(item, still) {
      const settle = (): void => {
        stop();
        draw(read(item).goal);
      };
      const { goal, walls } = read(item);
      if (place === null || still || prefersReducedMotion() || place.down !== goal.down) settle();
      else flow(place, goal, walls);

      const layout = (): string => [list.clientWidth, list.clientHeight, item.offsetWidth, item.offsetHeight].join();
      let size = layout();
      const observer = new ResizeObserver(() => {
        const next = layout();
        if (next !== size) settle();
        size = next;
      });
      observer.observe(list);
      observer.observe(item);
      const stopListening = onReducedMotionChange(settle);
      return () => {
        observer.disconnect();
        stopListening();
      };
    },
  };
}
