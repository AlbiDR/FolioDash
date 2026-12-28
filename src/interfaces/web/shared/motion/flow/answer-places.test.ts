import { describe, expect, it } from "vitest";
import { boxesFrom, insetsAt, lowerEdgeAt, sameBoxes } from "./answer-places";

/** Two boxes, 60 high and 8 apart, in a list that starts at 100. The last holds 200 more under its answer. */
const DRAWN = [
  { box: { top: 100, bottom: 160 }, answer: { top: 101, bottom: 150 }, border: 1 },
  { box: { top: 168, bottom: 428 }, answer: { top: 169, bottom: 227 }, border: 1 },
];

describe("boxesFrom", () => {
  it("measures from the top of the list, and the last box without what it unfolded", () => {
    expect(boxesFrom(100, DRAWN)).toEqual({
      edges: [
        [0, 60],
        [68, 128],
      ],
      height: 128,
    });
  });

  it("takes a last box without an answer as it is, and has no height without boxes", () => {
    expect(boxesFrom(100, [{ box: { top: 100, bottom: 160 }, answer: undefined, border: 0 }]).height).toBe(60);
    expect(boxesFrom(100, [])).toEqual({ edges: [], height: 0 });
  });
});

describe("sameBoxes", () => {
  const boxes = boxesFrom(100, DRAWN);

  it("does not see less than a screen can show, and sees a longer answer", () => {
    expect(sameBoxes({ ...boxes, edges: [[0, 60.01], boxes.edges[1] ?? [0, 0]] }, boxes)).toBe(true);
    expect(sameBoxes({ ...boxes, edges: [[0, 80], boxes.edges[1] ?? [0, 0]] }, boxes)).toBe(false);
  });

  it("finds nothing the same as boxes that were never measured, or were fewer", () => {
    expect(sameBoxes(boxes, null)).toBe(false);
    expect(sameBoxes(boxes, boxesFrom(100, DRAWN.slice(0, 1)))).toBe(false);
  });
});

describe("the ring's edges", () => {
  it("keeps a fixed distance around a box, and the end of the list around the last", () => {
    expect(insetsAt([0, 60], 128)).toEqual({ top: "0.00px", bottom: "calc(100% - 60.00px)" });
    expect(insetsAt([68, 128], 128)).toEqual({ top: "68.00px", bottom: "0px" });
  });

  it("is a part of the height on the way, so it grows with the list", () => {
    expect(lowerEdgeAt(128, 128)).toEqual({ bottom: "0.000%" });
    expect(lowerEdgeAt(32, 128)).toEqual({ bottom: "75.000%" });
  });
});
