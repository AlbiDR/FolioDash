import { describe, expect, it } from "vitest";
import { estimatedGapAt, estimatedGapPath, estimatedGaps, estimatedGapValue } from "./estimated-gap";

describe("illustrative midpoint path", () => {
  it("keeps recorded endpoints and applies the recorded net cash as a midpoint jump", () => {
    const path = estimatedGapPath({
      start: 0,
      end: 100,
      startCents: 1_000_000,
      endCents: 1_500_000,
      netCashCents: 400_000,
    });
    expect(path).not.toBeNull();
    if (path === null) throw new Error("Expected an illustrative path");
    expect(path.beforeCashCents).toBe(1_050_000);
    expect(path.afterCashCents).toBe(1_450_000);
    expect(estimatedGapValue(path, 25)).toBe(1_025_000);
    expect(estimatedGapValue(path, 50)).toBe(1_450_000);
    expect(estimatedGapValue(path, 75)).toBe(1_475_000);
    expect(estimatedGapValue(path, 0)).toBeNull();
    expect(estimatedGapValue(path, 100)).toBeNull();
  });

  it("leaves impossible negative paths and invalid endpoints unavailable", () => {
    expect(estimatedGapPath({ start: 0, end: 10, startCents: 100, endCents: 10, netCashCents: 200 })).toBeNull();
    expect(estimatedGapPath({ start: 0, end: 10, startCents: 10, endCents: 100, netCashCents: -200 })).toBeNull();
    expect(estimatedGapPath({ start: 10, end: 10, startCents: 10, endCents: 100, netCashCents: 0 })).toBeNull();
    expect(estimatedGapPath({ start: 0, end: 10, startCents: Number.NaN, endCents: 100, netCashCents: 0 })).toBeNull();
  });

  it("accepts real zeroes and keeps a no-flow path continuous", () => {
    const path = estimatedGapPath({ start: 0, end: 10, startCents: 0, endCents: 100, netCashCents: 0 });
    expect(path?.beforeCashCents).toBe(50);
    expect(path?.afterCashCents).toBe(50);
  });

  it("uses consecutive statements and never crosses missing values or lifecycle breaks", () => {
    const day = 86_400_000;
    const paths = estimatedGaps([
      { time: 0, valueCents: 100, netInvestedCents: 100 },
      { time: 3 * day, valueCents: 120, netInvestedCents: 100 },
      { time: 6 * day, valueCents: null, netInvestedCents: null },
      { time: 9 * day, valueCents: 130, netInvestedCents: 100 },
      { time: 12 * day, valueCents: 140, netInvestedCents: 100, breakBefore: true },
      { time: 13 * day, valueCents: 150, netInvestedCents: 100 },
    ]);
    expect(paths.map(({ start, end }) => [start, end])).toEqual([[0, 3 * day]]);
    expect(estimatedGapAt(paths, day)).toBe(paths[0]);
    expect(estimatedGapAt(paths, 0)).toBeNull();
    expect(estimatedGapAt(paths, 3 * day)).toBeNull();
    expect(estimatedGapAt(paths, 7 * day)).toBeNull();
    expect(estimatedGapAt(paths, Number.NaN)).toBeNull();
    expect(
      estimatedGaps([
        { time: 3 * day, valueCents: 120, netInvestedCents: 100 },
        { time: 0, valueCents: 100, netInvestedCents: 100 },
      ]),
    ).toEqual([]);
  });
});
