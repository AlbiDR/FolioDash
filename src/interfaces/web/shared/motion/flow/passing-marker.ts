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

/** The four edges of the marker: along the list, then across it. */
export type Places = readonly [...along: Edges, ...across: Edges];

/** How a list's places are counted in pixels and drawn. */
interface Way {
  /** The edges of an item. Null for a place outside a list whose items have no order in space. */
  places(place: number): Places | null;
  /** How far each pair of edges may go. */
  readonly walls: readonly [Edges, Edges];
  readonly draw: (places: Places) => Readonly<Record<string, string>>;
}

type Box = Pick<DOMRect, "top" | "left" | "bottom" | "right" | "width" | "height">;

/** Items at one distance: drawn as parts of the list as it is now, so the marker stays on them when the list changes its
 * size on the way. */
function evenWay({ down, pitch, gap }: NonNullable<ReturnType<typeof trackOf>>, count: number): Way {
  // A plain part of the list and no sum with pixels, which Safari zooms twice while it is animated.
  const share = (edge: number): string => `${((edge / (pitch * count - gap)) * 100).toFixed(4)}%`;
  return {
    places(place) {
      const [near, far] = edgesAt(place, count);
      return [near * pitch, far * pitch, 0, 0];
    },
    walls: [
      [0, count * pitch],
      [0, 0],
    ],
    draw: ([near, far]) =>
      // style-allow layout-motion: Flow, the one exception UXC-12 names: the empty marker lies out of the flow and moves nothing beside it
      down
        ? { top: share(near), bottom: share(pitch * count - far) }
        : { left: share(near), right: share(pitch * count - far) },
  };
}

/** Items of different sizes, on one line or several: the marker goes from box to box, along and across by the same rule. */
export function freeWay(boxes: readonly Box[], frame: Pick<DOMRect, "top" | "left" | "width" | "height">): Way | null {
  if (boxes.length < 2 || boxes.some((box) => box.width === 0)) return null;
  const px = (at: number): string => `${at.toFixed(2)}px`;
  return {
    places(place) {
      const box = boxes[place];
      if (box === undefined) return null;
      return [box.left - frame.left, box.right - frame.left, box.top - frame.top, box.bottom - frame.top];
    },
    walls: [
      [0, frame.width],
      [0, frame.height],
    ],
    draw: ([left, right, top, bottom]) =>
      // style-allow layout-motion: Flow, as above
      ({ left: px(left), right: px(frame.width - right), top: px(top), bottom: px(frame.height - bottom) }),
  };
}

interface Passing {
  readonly marker: HTMLElement;
  readonly edges: EdgeMotion<Places>;
  readonly way: Way;
}

/** Puts the look of the chosen item on the marker, or gives it back, in one frame and with no transition between. */
function handOver(list: HTMLElement, passing: boolean): void {
  list.dataset["handing"] = "";
  list.toggleAttribute("data-passing", passing);
  for (const button of list.querySelectorAll("button")) getComputedStyle(button).getPropertyValue("background-color");
  delete list.dataset["handing"];
}

/**
 * The marker of the chosen item flowing to the next one in a list of rows, tiles or chips (Flow, edge-paths.ts). At rest the chosen item draws its own look and there is no marker; on the way the marker draws it, over
 * the items. `items` are the keys of the list in their order, and `chosen` may be none of them: then the marker leaves
 * past the end where the chosen one lies, and comes back from there. The state is true at once. Pressed midway it turns
 * from where it is drawn. Items at one distance may change their size meanwhile; items of different sizes may stand on several lines. Under
 * reduced motion the next one is marked at once.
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
    const [start, goal] = [edgesAt(from, count), edgesAt(to, count)];
    if (state.live === null && start[0] === goal[0] && start[1] === goal[1]) return;
    if (prefersReducedMotion()) {
      end();
      return;
    }
    const buttons = [...node.querySelectorAll<HTMLElement>("button")];
    const boxes = buttons.map((button) => button.getBoundingClientRect());
    const track = trackOf(boxes);
    const way =
      state.live?.way ?? (track === null ? freeWay(boxes, node.getBoundingClientRect()) : evenWay(track, count));
    const aim = way?.places(to) ?? null;
    const origin = way?.places(from) ?? null;
    if (way === null || aim === null || origin === null || buttons.length !== count) {
      end();
      return;
    }
    if (state.live === null) {
      const marker = document.createElement("span");
      marker.className = "passing-marker";
      marker.ariaHidden = "true";
      marker.style.borderRadius = getComputedStyle(buttons[0] ?? node).borderRadius;
      const edges = createEdgeMotion<Places>([{ element: marker, at: way.draw }], () => {
        if (state.live !== null && !state.live.edges.moving()) end();
      });
      node.append(marker);
      edges.put(origin);
      state.live = { marker, edges, way };
      handOver(node, true);
    }
    const { edges } = state.live;
    const drawn = edges.now();
    if (drawn === null) return;
    const style = getComputedStyle(node);
    const times = {
      front: timingFrom(style, "--time-place-front").duration,
      hold: timingFrom(style, "--time-place-hold").duration,
      back: timingFrom(style, "--time-place").duration,
    };
    const moving = edges.moving();
    const along = edgePaths([drawn[0], drawn[1]], [aim[0], aim[1]], way.walls[0], moving, times);
    const across = edgePaths([drawn[2], drawn[3]], [aim[2], aim[3]], way.walls[1], moving, times);
    edges.to(aim, [...along, ...across]);
  }, [first, chosen]);
  useLayoutEffect(() => end, []);
}
