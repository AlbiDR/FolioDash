import { describe, expect, it } from "vitest";
import { estimatedGapAt, estimatedGapPath, estimatedGaps, estimatedPriceGaps } from "./estimated-gap";

describe("illustrative path with cash at the closing statement", () => {
  it("keeps recorded endpoints and steps by the net cash at the statement that records it", () => {
    const path = estimatedGapPath({
      start: 0,
      end: 100,
      startCents: 1_000_000,
      endCents: 1_500_000,
      netCashCents: 400_000,
    });
    expect(path).not.toBeNull();
    if (path === null) throw new Error("Expected an illustrative path");
    // 1,500,000 recorded less 400,000 added: 1,100,000 just before the cash; half-way 1,050,000 on the straight line.
    expect(path.beforeCashCents).toBe(1_100_000);
    expect(path.middleCents).toBe(1_050_000);
    expect(path.endCents).toBe(1_500_000);
  });

  it("leaves impossible negative paths and invalid endpoints unavailable", () => {
    // 200 added but only 10 recorded: the value before the cash would be -190.
    expect(estimatedGapPath({ start: 0, end: 10, startCents: 100, endCents: 10, netCashCents: 200 })).toBeNull();
    // 200 taken out leaving 100: the fund was worth 300 just before, a possible path.
    expect(
      estimatedGapPath({ start: 0, end: 10, startCents: 10, endCents: 100, netCashCents: -200 })?.beforeCashCents,
    ).toBe(300);
    expect(estimatedGapPath({ start: 10, end: 10, startCents: 10, endCents: 100, netCashCents: 0 })).toBeNull();
    expect(estimatedGapPath({ start: 0, end: 10, startCents: Number.NaN, endCents: 100, netCashCents: 0 })).toBeNull();
  });

  it("accepts real zeroes and keeps a no-flow path continuous", () => {
    const path = estimatedGapPath({ start: 0, end: 10, startCents: 0, endCents: 100, netCashCents: 0 });
    expect(path?.middleCents).toBe(50);
    expect(path?.beforeCashCents).toBe(100);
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

describe("illustrative path for a price", () => {
  const day = 86_400_000;
  it("joins two adjacent prices with no cash step, and carries euros times 100", () => {
    const [path, ...rest] = estimatedPriceGaps([
      { time: 0, price: 10 },
      { time: 4 * day, price: 12.5 },
    ]);
    expect(rest).toEqual([]);
    expect(path).toMatchObject({ start: 0, middle: 2 * day, end: 4 * day, startCents: 1000, endCents: 1250 });
    expect(path?.middleCents).toBe(1125);
    expect(path?.beforeCashCents).toBe(path?.endCents);
    expect(path?.heldNetInvestedCents).toBeNull();
  });

  it("illustrates nothing across a missing price, a new start, or a next day", () => {
    expect(
      estimatedPriceGaps([
        { time: 0, price: 10 },
        { time: 4 * day, price: null },
        { time: 8 * day, price: 11 },
        { time: 12 * day, price: 12, breakBefore: true },
        { time: 13 * day, price: 13 },
      ]),
    ).toEqual([]);
    expect(
      estimatedPriceGaps([
        { time: 5, price: 1 },
        { time: 5, price: 2 },
      ]),
    ).toEqual([]);
  });
});
