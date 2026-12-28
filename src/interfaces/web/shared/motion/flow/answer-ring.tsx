import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { timingFrom } from "../animate";
import { createEdgeMotion, type EdgeMotion } from "../edge-motion";
import { type Boxes, boxesFrom, insetsAt, lowerEdgeAt, sameBoxes } from "./answer-places";
import { type Edges, edgePaths } from "./edge-paths";
import "./answer-ring.css";

/** The boxes as they are drawn now, or null while the list is not. */
function boxesOf(ring: HTMLElement): Boxes | null {
  const list = ring.parentElement;
  if (list === null || list.offsetWidth === 0) return null;
  const boxes = [...list.children].filter((child) => child !== ring);
  return boxesFrom(
    list.getBoundingClientRect().top,
    boxes.map((box) => ({
      box: box.getBoundingClientRect(),
      answer: box.firstElementChild?.getBoundingClientRect(),
      border: box.clientTop,
    })),
  );
}

/**
 * The accent edge around the chosen one of several answer boxes. It flows from one box to the next as a thumb does along
 * its track (choice-thumb.tsx): the front edge goes ahead, the back edge holds the old box and then lets go.
 *
 * On the way its lower edge is a part of the height of the list, which holds while the last box unfolds or folds: the edge
 * goes with the box and is never measured again. It takes its place without moving on arrival, after a resize and under
 * reduced motion.
 */
export function AnswerRing(props: {
  /** Which box is chosen, counted from 0; below 0, none is. */
  readonly chosen: number;
}): JSX.Element {
  const ring = useRef<HTMLSpanElement>(null);
  const edges = useRef<EdgeMotion<Edges> | null>(null);
  const boxes = useRef<Boxes | null>(null);
  const chosen = useRef(props.chosen);
  chosen.current = props.chosen;

  const goal = (): Edges | undefined => boxes.current?.edges[chosen.current];
  useLayoutEffect(() => {
    const node = ring.current;
    if (node === null) return;
    edges.current ??= createEdgeMotion<Edges>(
      [
        {
          element: node,
          // Flow, the one exception UXC-12 names: the empty ring lies out of the flow and moves nothing beside it.
          at: (place) => insetsAt(place, boxes.current?.height ?? 0),
          passing: ([, end]) => lowerEdgeAt(end, boxes.current?.height ?? 1),
        },
      ],
      () => undefined,
    );
    const from = edges.current.now();
    boxes.current = boxesOf(node);
    const to = goal();
    if (to === undefined || boxes.current === null) {
      edges.current.stop();
      return;
    }
    if (from === null) {
      edges.current.put(to);
      return;
    }
    const style = getComputedStyle(node);
    const times = {
      front: timingFrom(style, "--time-flow-front").duration,
      hold: timingFrom(style, "--time-flow-hold").duration,
      back: timingFrom(style, "--time-flow").duration,
    };
    edges.current.to(to, edgePaths(from, to, [0, boxes.current.height], edges.current.moving(), times));
  }, [props.chosen]);

  // A resize, a late font or longer words change how high an answer is: the ring follows at once.
  useLayoutEffect(() => {
    const node = ring.current;
    const list = node?.parentElement;
    if (node === null || list === null || list === undefined) return undefined;
    const resize = new ResizeObserver(() => {
      const now = boxesOf(node);
      if (now === null || sameBoxes(now, boxes.current)) return;
      boxes.current = now;
      const to = goal();
      if (to !== undefined) edges.current?.put(to);
    });
    resize.observe(list);
    return () => {
      resize.disconnect();
      edges.current?.stop();
    };
  }, []);
  return <span ref={ring} class="answer-ring" data-on={props.chosen >= 0} aria-hidden="true" />;
}
