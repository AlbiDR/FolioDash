import { describe, expect, it } from "vitest";
import type { ChartSeries } from "../line-chart-geometry";
import { estimatedGaps } from "./estimated-gap";
import { filledReader, filledValue } from "./estimated-gap-layer";

const DAY = 86_400_000;

// Day 0: 1,000 recorded. Day 10: 1,500 recorded, with 400 added between the two statements (FD-033).
const paths = estimatedGaps([
  { time: 0, valueCents: 100_000, netInvestedCents: 100_000 },
  { time: 10 * DAY, valueCents: 150_000, netInvestedCents: 140_000 },
]);
const observations: readonly ChartSeries[] = [
  {
    id: "value",
    label: "Value",
    points: [
      { time: 0, value: 1000 },
      { time: 10 * DAY, value: 1500 },
    ],
  },
];

describe("filled line with cash at the statement that records it", () => {
  it("follows the market movement through the gap and steps by the cash only at the closing statement", () => {
    // Market movement: 1,000 to 1,500 - 400 = 1,100. Half-way is 1,050 on the straight line, not a jump.
    expect(filledValue(paths, observations, 5 * DAY)).toBeCloseTo(1050, 6);
    // A day before the statement the line is still below 1,100: no cash has been added yet.
    expect(filledValue(paths, observations, 9 * DAY)).toBeLessThan(1100);
  });

  it("reads the recorded value on the statement's own date", () => {
    expect(filledValue(paths, observations, 10 * DAY)).toBe(1500);
    expect(filledValue(paths, observations, 0)).toBe(1000);
  });

  it("reads the same day alike whatever was read before", () => {
    const read = filledReader(paths, observations);
    for (const day of [3, 10, 10, 0, 7.5, 5, 9, 10, 1, -1, 11, 4]) {
      expect(read(day * DAY)).toBe(filledValue(paths, observations, day * DAY));
    }
  });
});
