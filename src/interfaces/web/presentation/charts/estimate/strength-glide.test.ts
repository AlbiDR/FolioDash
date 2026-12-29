import { describe, expect, it } from "vitest";
import { type Strengths, strengthAt, strengthsBetween } from "./strength-glide";

const old: Strengths = { from: 0, to: 100, values: [1, 0.2, 1] };
const own: Strengths = { from: 50, to: 100, values: [0.4, 1, 1] };

describe("the strength of a line while the period changes", () => {
  it("is read between two stops, and beyond an end is that end's", () => {
    expect(strengthAt(old, 25)).toBeCloseTo(0.6);
    expect(strengthAt(own, 0)).toBe(0.4);
    expect(strengthAt(own, 500)).toBe(1);
  });

  it("starts as the old line was drawn, over the days then on screen", () => {
    const start = strengthsBetween(old, own, 0, [0, 100]);
    expect(start.values).toEqual([1, 0.2, 1]);
  });

  it("ends exactly as the new line is drawn, so nothing changes when the camera settles", () => {
    expect(strengthsBetween(old, own, 1, [50, 100])).toEqual(own);
  });

  it("is halfway between the two on the way", () => {
    expect(strengthsBetween(old, own, 0.5, [50, 100]).values[0]).toBeCloseTo(0.3);
  });
});
