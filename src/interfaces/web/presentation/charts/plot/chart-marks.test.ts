import { describe, expect, it } from "vitest";
import { CHECKPOINT_READ_REACH, CHECKPOINT_REACH, diamond, ringRadius } from "./chart-marks";

describe("the marks of a line chart", () => {
  it("draws a month's close larger than a statement, an estimate smaller, and all smaller on a phone", () => {
    for (const [width, close, statement, estimate] of [
      [290, 2.8, 2.24, 1.89],
      [700, 3.4, 2.72, 2.3],
    ] as const) {
      // The outer edge: the radius and the outer half of the ring's own stroke.
      expect(ringRadius(width, "close") + 1.75 / 2).toBeCloseTo(close, 1);
      expect(ringRadius(width, "statement") + 1.25 / 2).toBeCloseTo(statement, 1);
      expect(ringRadius(width, "estimate") + 1.25 / 2).toBeCloseTo(estimate, 1);
    }
  });

  it("keeps a checkpoint centered on its observation at both sizes", () => {
    const at = { x: 40.25, y: 12.5 };
    for (const reach of [CHECKPOINT_REACH, CHECKPOINT_READ_REACH]) {
      const numbers = [...diamond(at, reach).matchAll(/-?\d+(?:\.\d+)?/gu)].map(([text]) => Number(text));
      const xs = numbers.filter((_, index) => index % 2 === 0);
      const ys = numbers.filter((_, index) => index % 2 === 1);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBe(at.x);
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBe(at.y);
      expect(Math.max(...xs) - at.x).toBe(reach);
    }
  });
});
