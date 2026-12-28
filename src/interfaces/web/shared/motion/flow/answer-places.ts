/** Where the edge around an answer box stands (answer-ring.tsx). Numbers only: nothing here reads or draws the page. */
import type { Edges } from "./edge-paths";

/** The boxes a ring goes between, as they are while nothing is unfolded, and how high they are together then. */
export interface Boxes {
  readonly edges: readonly Edges[];
  readonly height: number;
}

interface Side {
  readonly top: number;
  readonly bottom: number;
}

/** A box as it is drawn: the box itself, the answer at its top, and how wide its border is. */
export interface DrawnBox {
  readonly box: Side;
  readonly answer: Side | undefined;
  readonly border: number;
}

/**
 * The places of the boxes in a list whose top is at `from`. The last box may hold more questions under its answer. It is
 * measured without them, so it is as high as its answer.
 */
export function boxesFrom(from: number, drawn: readonly DrawnBox[]): Boxes {
  const last = drawn.length - 1;
  const edges = drawn.map(({ box, answer, border }, index): Edges => {
    const end = index === last && answer !== undefined ? answer.bottom + border : box.bottom;
    return [box.top - from, end - from];
  });
  return { edges, height: edges.at(-1)?.[1] ?? 0 };
}

/** Whether two measurements place every box the same, but for what no screen can show. */
export function sameBoxes(now: Boxes, before: Boxes | null): boolean {
  return now.edges.every((edge, index) =>
    edge.every((place, side) => Math.abs(place - (before?.edges[index]?.[side] ?? Infinity)) < 0.05),
  );
}

const px = (value: number): string => `${value.toFixed(2)}px`;

/** The ring at rest: at a fixed distance from the top, or for the last box at the end of the list, however long it gets. */
export function insetsAt([start, end]: Edges, height: number): { readonly top: string; readonly bottom: string } {
  return { top: px(start), bottom: end >= height - 0.5 ? "0px" : `calc(100% - ${px(end)})` };
}

/** The ring's lower edge on its way: a part of the list's height, so it rides on a box that unfolds meanwhile. */
export function lowerEdgeAt(end: number, height: number): { readonly bottom: string } {
  return { bottom: `${((1 - end / height) * 100).toFixed(3)}%` };
}
