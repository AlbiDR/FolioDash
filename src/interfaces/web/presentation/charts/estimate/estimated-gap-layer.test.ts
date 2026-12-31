import { describe, expect, it } from "vitest";
import type { ChartSeries } from "../line-chart-geometry";
import { estimatedGaps } from "./estimated-gap";
import { filledReader, filledValue } from "./estimated-gap-layer";
import { monotoneReader } from "./monotone";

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

describe("filled line between the points of a week or month", () => {
  const points = [
    { time: 0, value: 1000 },
    { time: 7 * DAY, value: 1010 },
    { time: 14 * DAY, value: 1100 },
    { time: 21 * DAY, value: 1130 },
  ];
  const line = [{ id: "value", label: "Value", points }];
  const gaps = (netInvested: readonly number[]) =>
    estimatedGaps(
      points.map(({ time, value }, index) => ({
        time,
        valueCents: value * 100,
        netInvestedCents: (netInvested[index] ?? 0) * 100,
      })),
    ).map((path) => ({ ...path, stepped: true as const }));

  it("is the one curve through its points, with nothing hidden between them (owner, 2026-12-31)", () => {
    const read = filledReader(gaps([900, 900, 900, 900]), line);
    const curve = monotoneReader(points.map(({ time, value }) => ({ x: time, y: value })));
    for (let day = 0; day <= 21; day += 0.5) expect(read(day * DAY)).toBeCloseTo(curve(day * DAY) ?? NaN, 6);
    // Half-way on the straight line would be 1,055: a point no dot shows.
    expect(read(10.5 * DAY)).not.toBeCloseTo(1055, 0);
  });

  it("still steps by the cash at the point that counts it", () => {
    const read = filledReader(gaps([900, 900, 960, 960]), line);
    expect(read(14 * DAY - 1)).toBeCloseTo(1040, 2);
    expect(read(14 * DAY)).toBe(1100);
    expect(read(7 * DAY)).toBe(1010);
  });
});
