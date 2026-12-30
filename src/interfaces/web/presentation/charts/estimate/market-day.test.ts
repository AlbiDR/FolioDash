import { describe, expect, it } from "vitest";
import type { ChartGeometry, ChartSeries } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateExtents, filledValue } from "./estimated-gap-layer";
import { lineStrength } from "./line-strength";
import { estimatedStretches, lineSegments, marketDayAt, marketKind } from "./market-day";
import { estimatedName, withListedDays } from "./use-estimated-inputs";

const DAY = 86_400_000;
/** Monday 5 January 2026. */
const monday = Date.UTC(2026, 0, 5);
const at = (offset: number): number => monday + offset * DAY;
const day = (offset: number, cents: number, priced = 2) => ({
  time: at(offset),
  cents,
  priced,
  held: 2,
});
/** A statement on Monday, prices to Friday 16 January except on Wednesday 7, and none in the days before the next one. */
const known = [day(1, 101_00), day(3, 103_00), day(4, 104_00), day(7, 105_00, 1), day(8, 106_00)];
const between: EstimatedGapPath = {
  start: at(0),
  middle: at(7),
  end: at(14),
  startCents: 100_00,
  middleCents: 105_00,
  beforeCashCents: 110_00,
  endCents: 110_00,
  heldNetInvestedCents: 90_00,
  days: known,
  known,
};
const after = [day(15, 111_00), day(16, 120_00)];
const tail: EstimatedGapPath = { ...between, start: at(14), end: at(16), days: after, known: after, tail: true };
const paths = [between, tail];
const observations: readonly ChartSeries[] = [
  {
    id: "value",
    label: "Value",
    points: [0, 14].map((offset) => ({ time: at(offset), value: 100 + (offset / 14) * 10 })),
  },
];

describe("days with a published price", () => {
  it("are named Market, and say how many funds have a price where some have none", () => {
    expect(marketKind(day(1, 1))).toBe("Market");
    expect(estimatedName(at(7), paths).kind).toBe("Market · 1 of 2 funds");
    expect(estimatedName(at(2), paths).kind).toBe("Estimated");
    expect(marketDayAt(paths, at(16))?.cents).toBe(120_00);
    expect(marketDayAt(paths, at(14))).toBeNull();
  });

  it("are what the line passes through, up to the newest one, and the axes make room for them", () => {
    for (const { time, cents } of [...known, ...after])
      expect(filledValue(paths, observations, time)).toBe(cents / 100);
    const values = estimateExtents(paths, observations).points.map(({ value }) => value);
    expect(Math.max(...values.map(Number))).toBe(120);
  });

  it("are listed with the chart's own points, with net invested only where it is known", () => {
    const invested: ChartSeries = {
      id: "invested",
      label: "Net invested",
      dashed: true,
      points: [{ time: at(0), value: 90 }],
    };
    const [value, money] = withListedDays([...observations, invested], paths);
    expect(value?.points).toHaveLength(9);
    expect(money?.points.every((point) => point.value === 90)).toBe(true);
    expect(withListedDays(observations, [{ ...between, days: [] }])).toBe(observations);
  });
});

describe("the strength of the line", () => {
  const geometry = {
    domain: { time: [at(0), at(16)], value: [0, 200] },
    plot: { left: 0, top: 0, width: 800, height: 100 },
  } as unknown as ChartGeometry;
  const strengthOn = (offset: number, drawn: readonly EstimatedGapPath[] = paths): number | undefined =>
    lineStrength(geometry, drawn)?.stops[offset * 10];

  it("counts every day without a price as estimated, whatever day it is", () => {
    expect(estimatedStretches(paths)).toEqual([
      { from: at(1), to: at(3), start: 1, end: 1, gap: true },
      { from: at(4), to: at(7), start: 1, end: 0.5, gap: true },
      { from: at(7), to: at(8), start: 0.5, end: 1, gap: false },
      { from: at(8), to: at(14), start: 1, end: 1, gap: true },
    ]);
  });

  it("is one tone for each piece between two points on Weekly and Monthly, by the days known in it", () => {
    const stepped = [
      { ...between, days: [day(4, 104_00), { ...day(11, 104_00), priced: 0 }], stepped: true as const },
      tail,
    ];
    expect(lineSegments(stepped)).toEqual([
      { from: at(0), to: at(4), factual: 0.75 },
      { from: at(4), to: at(11), factual: 1.5 / 7 },
      { from: at(11), to: at(14), factual: 1 / 3 },
      { from: at(14), to: at(15), factual: 1 },
      { from: at(15), to: at(16), factual: 1 },
    ]);
    for (const offset of [1, 2, 3]) expect(strengthOn(offset, stepped)).toBeCloseTo(0.85, 5);
    for (const offset of [5, 7, 9, 10]) expect(strengthOn(offset, stepped)).toBeCloseTo(0.4 + (0.6 * 1.5) / 7, 5);
  });

  it("is as strong as the value is factual on each day, whatever day it is", () => {
    for (const offset of [0, 1, 3, 4, 8, 14, 15, 16]) expect(strengthOn(offset)).toBeCloseTo(1, 1);
    for (const offset of [2, 5, 6, 10, 11, 12]) expect(strengthOn(offset)).toBeCloseTo(0.4, 1);
    expect(strengthOn(7)).toBeCloseTo(0.7, 1);
    const three = known.map((entry) => (entry.time === at(7) ? { ...entry, priced: 3, held: 4 } : entry));
    expect(strengthOn(7, [{ ...between, days: three, known: three }])).toBeCloseTo(0.85, 1);
  });

  it("eases without a jump, and is left alone without prices", () => {
    const stops = lineStrength(geometry, paths)?.stops ?? [];
    for (const [index, stop] of stops.entries()) expect(Math.abs(stop - (stops[index - 1] ?? stop))).toBeLessThan(0.35);
    expect(lineStrength(geometry, [{ ...between, days: [], known: [] }])).toBeUndefined();
  });
});
