import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { timingFrom } from "../animate";
import { createEdgeMotion, type EdgeMotion } from "../edge-motion";
import { prefersReducedMotion } from "../reduced-motion";
import { type Edges, edgePaths } from "./edge-paths";
import "./passing-marker.css";

/** Where a key stands in an ordered list: its number, or just before the first or just after the last. */
export function placeAmong(keys: readonly string[], key: string): number {
  const index = keys.indexOf(key);
  if (index >= 0) return index;
  return key < (keys[0] ?? "") ? -1 : keys.length;
}

/** The two edges of a place, counted in items. Beyond an end both edges lie on that end, so the marker has no size. */
export function edgesAt(place: number, count: number): Edges {
  return [Math.min(count, Math.max(0, place)), Math.min(count, Math.max(0, place + 1))];
}

/** The items stand at one distance, down or across. Null when they do not, because then the marker would miss them. */
export function trackOf(boxes: readonly Pick<DOMRect, "top" | "left" | "bottom" | "width" | "height">[]) {
  const [first, second] = boxes;
  if (first === undefined || second === undefined || first.width === 0) return null;
  const down = second.top >= first.bottom - 1;
  const starts = boxes.map((box) => (down ? box.top : box.left));
  const pitch = (starts[1] ?? 0) - (starts[0] ?? 0);
  if (starts.some((start, index) => Math.abs(start - (starts[0] ?? 0) - index * pitch) > 1)) return null;
  return { down, pitch, gap: pitch - (down ? first.height : first.width) };
}

interface Passing {
  readonly marker: HTMLElement;
  readonly edges: EdgeMotion<Edges>;
  readonly pitch: number;
}

/** Puts the look of the chosen item on the marker, or gives it back, in one frame and with no transition between. */
function handOver(list: HTMLElement, passing: boolean): void {
  list.dataset["handing"] = "";
  list.toggleAttribute("data-passing", passing);
  for (const button of list.querySelectorAll("button")) getComputedStyle(button).getPropertyValue("background-color");
  delete list.dataset["handing"];
}

/**
 * The marker of the chosen item flowing to the next one in a list of rows or tiles that stand at one distance (Flow,
 * edge-paths.ts). At rest the chosen item draws its own look and there is no marker; on the way the marker draws it, over
 * the items. `items` are the keys of the list in their order, and `chosen` may be none of them: then the marker leaves
 * past the end where the chosen one lies, and comes back from there. The state is true at once. Pressed midway it turns
 * from where it is drawn. Under reduced motion, and where the items are of different sizes, the next one is marked at once.
 *
 * @catalogue Motion
 * @instead a chosen row whose mark jumps to another row
 */
export function usePassingMarker(list: RefObject<HTMLElement | null>, items: readonly string[], chosen: string): void {
  const [state] = useState(() => ({ items, chosen, live: null as Passing | null }));
  const first = items[0] ?? "";
  const end = (): void => {
    const { live } = state;
    if (live === null) return;
    state.live = null;
    live.edges.stop();
    live.marker.remove();
    if (list.current !== null) handOver(list.current, false);
  };
  useLayoutEffect(() => {
    const node = list.current;
    const before = placeAmong(state.items, state.chosen);
    const outside = before < 0 || before >= state.items.length;
    // A marker that is out of the list waits beside the chosen item, so another chosen one brings it in from there.
    const from = outside && state.chosen !== chosen ? placeAmong(items, state.chosen) : before;
    const to = placeAmong(items, chosen);
    state.items = items;
    state.chosen = chosen;
    if (node === null) return;
    const count = items.length;
    const goal = edgesAt(to, count);
    const start = edgesAt(from, count);
    if (state.live === null && start[0] === goal[0] && start[1] === goal[1]) return;
    if (prefersReducedMotion()) {
      end();
      return;
    }
    const buttons = [...node.querySelectorAll<HTMLElement>("button")];
    const track = trackOf(buttons.map((button) => button.getBoundingClientRect()));
    if (track === null || buttons.length !== count) {
      end();
      return;
    }
    if (state.live === null) {
      const marker = document.createElement("span");
      marker.className = "passing-marker";
      marker.ariaHidden = "true";
      marker.style.borderRadius = getComputedStyle(buttons[0] ?? node).borderRadius;
      const { down, pitch, gap } = track;
      const share = (edge: number): string => `calc((100% + ${String(gap)}px) * ${(edge / pitch / count).toFixed(5)})`;
      // The edges are in pixels of the list as it is now and drawn as parts of it, so the marker stays on its items when
      // the list changes its size on the way.
      const edges = createEdgeMotion<Edges>(
        [
          {
            element: marker,
            at: ([near, far]) =>
              // style-allow layout-motion: Flow, the one exception UXC-12 names: the empty marker lies out of the flow and moves nothing beside it
              down
                ? { top: share(near), bottom: share(pitch * count - far) }
                : { left: share(near), right: share(pitch * count - far) },
          },
        ],
        () => {
          if (state.live !== null && !state.live.edges.moving()) end();
        },
      );
      node.append(marker);
      edges.put([start[0] * pitch, start[1] * pitch]);
      state.live = { marker, edges, pitch };
      handOver(node, true);
    }
    const { edges, pitch } = state.live;
    const drawn = edges.now();
    if (drawn === null) return;
    const style = getComputedStyle(node);
    const times = {
      front: timingFrom(style, "--time-place-front").duration,
      hold: timingFrom(style, "--time-place-hold").duration,
      back: timingFrom(style, "--time-place").duration,
    };
    const aim: Edges = [goal[0] * pitch, goal[1] * pitch];
    edges.to(aim, edgePaths([drawn[0], drawn[1]], aim, [0, count * pitch], edges.moving(), times));
  }, [first, chosen]);
  useLayoutEffect(() => end, []);
}
