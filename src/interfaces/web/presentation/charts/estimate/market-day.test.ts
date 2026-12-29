import { describe, expect, it } from "vitest";
import type { ChartGeometry, ChartSeries } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateExtents, filledValue } from "./estimated-gap-layer";
import { lineStrength } from "./line-strength";
import { marketDayAt, marketKind, missesDay, quietStretches } from "./market-day";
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
  real: priced / 2,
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
  it("is quiet only where a trading day is missing or a fund has no price: a weekend misses nothing", () => {
    expect(missesDay(at(4), at(7))).toBe(false);
    expect(missesDay(at(1), at(3))).toBe(true);
    expect(quietStretches(paths)).toEqual([
      { from: at(1), to: at(3), share: 1 },
      { from: at(6.5), to: at(7.5), share: 0.5 },
      { from: at(8), to: at(14), share: 1 },
    ]);
  });

  it("eases from firm to quiet and back, and is left alone without prices", () => {
    const geometry = {
      domain: { time: [at(0), at(16)], value: [0, 200] },
      plot: { left: 0, top: 0, width: 800, height: 100 },
    } as unknown as ChartGeometry;
    const stops = lineStrength(geometry, paths)?.stops ?? [];
    expect(stops[0]).toBe(1);
    expect(stops.at(-1)).toBe(1);
    expect(Math.min(...stops)).toBeCloseTo(0.25, 2);
    for (const [index, stop] of stops.entries()) expect(Math.abs(stop - (stops[index - 1] ?? stop))).toBeLessThan(0.35);
    expect(lineStrength(geometry, [{ ...between, days: [], known: [] }])).toBeUndefined();
  });
});
