import { expect, it } from "vitest";
import { glideAt, paint, shareAt } from "./pen";

const pace = { start: 1000, duration: 400, eased: [0, 0.8, 1] };

it("runs on the easing of the page, and stands still before and after", () => {
  expect(shareAt(pace, 900)).toBe(0);
  expect(shareAt(pace, 1100)).toBeCloseTo(0.4);
  expect(shareAt(pace, 1200)).toBeCloseTo(0.8);
  expect(shareAt(pace, 1300)).toBeCloseTo(0.9);
  expect(shareAt(pace, 9999)).toBe(1);
});

it("is there at once when it takes no time", () => {
  expect(shareAt({ ...pace, duration: 0 }, 1000)).toBe(1);
});

it("carries a look that is on its way, such as a line that steps back", () => {
  expect(glideAt({ ...pace, from: 1, to: 0 }, 1200)).toBeCloseTo(0.2);
  expect(glideAt({ ...pace, from: 0.7, to: 0.7 }, 1200)).toBe(0.7);
});

it("writes a color as a canvas takes it", () => {
  expect(paint([1, 2, 3], 0.5)).toBe("rgb(1 2 3 / 0.500)");
});
