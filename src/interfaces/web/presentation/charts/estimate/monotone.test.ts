import { describe, expect, it } from "vitest";
import { monotoneReader, monotoneSegments, monotoneValue } from "./monotone";

// A sudden drop is where an unrestrained spline overshoots the neighbouring values.
const spiky = [10, 12, 30, 5, 6, 40, 38, 8].map((y, index) => ({
  x: [0, 30, 61, 91, 122, 152, 183, 213][index] ?? 0,
  y,
}));

describe("monotone curve", () => {
  it("passes through every point", () => {
    for (const point of spiky) expect(monotoneValue(spiky, point.x)).toBeCloseTo(point.y, 9);
  });

  it("never leaves the range of the two points it joins", () => {
    for (let index = 1; index < spiky.length; index++) {
      const from = spiky[index - 1];
      const to = spiky[index];
      if (from === undefined || to === undefined) continue;
      for (let step = 1; step < 20; step++) {
        const value = monotoneValue(spiky, from.x + ((to.x - from.x) * step) / 20) ?? NaN;
        expect(value).toBeGreaterThanOrEqual(Math.min(from.y, to.y) - 1e-9);
        expect(value).toBeLessThanOrEqual(Math.max(from.y, to.y) + 1e-9);
      }
    }
  });

  it("is worked out once, however many days are read on it", () => {
    let looks = 0;
    const long = Array.from({ length: 200 }, (_, x) => ({
      x,
      get y() {
        looks++;
        return x % 7;
      },
    }));
    const read = monotoneReader(long);
    read(0.5);
    const once = looks;
    for (let x = 1.5; x < 199; x++) read(x);
    // A reading looks at the two points around it, never at the whole line again.
    expect(looks - once).toBeLessThan(200 * 4);
  });

  it("reads the same whatever was read before", () => {
    const read = monotoneReader(spiky);
    const places = Array.from({ length: 427 }, (_, index) => ((index * 163) % 427) / 2);
    for (const x of [...places, ...spiky.map((point) => point.x), 213, 0, 61, 61]) {
      expect(read(x)).toBe(monotoneValue(spiky, x));
    }
    expect(read(-1)).toBeNull();
    expect(read(214)).toBeNull();
  });

  it("keeps its control points inside the range too, so the drawing agrees with the values read", () => {
    for (const segment of monotoneSegments(spiky)) {
      const low = Math.min(segment.from.y, segment.to.y);
      const high = Math.max(segment.from.y, segment.to.y);
      for (const control of [segment.c1, segment.c2]) {
        expect(control.y).toBeGreaterThanOrEqual(low - 1e-9);
        expect(control.y).toBeLessThanOrEqual(high + 1e-9);
      }
    }
  });

  it("is a straight line through two points, and has no value outside its points", () => {
    const two = [
      { x: 0, y: 0 },
      { x: 10, y: 20 },
    ];
    expect(monotoneValue(two, 5)).toBeCloseTo(10, 9);
    expect(monotoneValue(two, 11)).toBeNull();
  });

  it("gives the same curve in data units and in scaled screen units", () => {
    const screen = spiky.map((point) => ({ x: 40 + point.x * 2.5, y: 300 - point.y * 4 }));
    for (const x of [15, 70, 100, 200]) {
      const data = monotoneValue(spiky, x) ?? NaN;
      expect(monotoneValue(screen, 40 + x * 2.5)).toBeCloseTo(300 - data * 4, 6);
    }
  });
});
