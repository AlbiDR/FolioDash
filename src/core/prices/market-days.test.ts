import { describe, expect, it } from "vitest";
import type { IsoDate } from "../values/iso-date";
import type { EuroCents } from "../values/money";
import { type PricedHolding, euroPrices, isMarketPrices, marketShares, marketValues } from "./market-days";

const day = (text: string): IsoDate => text as IsoDate;
const time = (text: string): number => Date.parse(`${text}T00:00:00Z`);
const cents = (amounts: readonly (number | null)[]): (EuroCents | null)[] => amounts as (EuroCents | null)[];
const DATES = ["2026-01-05", "2026-01-09", "2026-01-14"].map(day);

/** Ten shares, then twelve: 200,00 is paid in at the last statement. */
const bought: PricedHolding = {
  values: cents([100_00, 104_00, 132_00]),
  netInvested: cents([100_00, 100_00, 120_00]),
  units: ["10", "10", "12"],
  prices: [
    [day("2026-01-06"), 10.1],
    [day("2026-01-07"), 10.2],
    [day("2026-01-12"), 10.5],
    [day("2026-01-15"), 11.2],
  ],
};

describe("euro prices", () => {
  it("are the published ones, or the dollar ones at that day's rate", () => {
    const series = [
      { date: day("2026-01-06"), price: "10.5" },
      { date: day("2026-01-07"), price: "11" },
    ];
    expect(euroPrices(series, null)).toEqual([
      ["2026-01-06", 10.5],
      ["2026-01-07", 11],
    ]);
    expect(euroPrices(series, [{ date: day("2026-01-07"), price: "1.1" }])).toEqual([["2026-01-07", 10]]);
  });

  it("are read back from the device only when every day is a day and every price a price", () => {
    expect(isMarketPrices({ FUND: [["2026-01-06", 10.5]] })).toBe(true);
    for (const wrong of [null, [], { FUND: 1 }, { FUND: [["2026-01-06", 0]] }, { FUND: [["6 January", 1]] }])
      expect(isMarketPrices(wrong)).toBe(false);
    expect(
      isMarketPrices({
        FUND: [
          ["2026-01-07", 1],
          ["2026-01-06", 1],
        ],
      }),
    ).toBe(false);
  });
});

describe("market values", () => {
  it("are the shares of the statement before at that day's price, so new money counts at the statement that records it", () => {
    const line = marketValues([bought], DATES);
    expect(line?.stretches.map(({ start, end, days }) => [start, end, days.map((entry) => entry.cents)])).toEqual([
      [time("2026-01-05"), time("2026-01-09"), [101_00, 102_00]],
      [time("2026-01-09"), time("2026-01-14"), [105_00]],
      [time("2026-01-14"), null, [134_40]],
    ]);
    expect(line?.sharesKept).toEqual([false, true, false]);
  });

  it("estimate a fund without a price that day between its known values, less money that moves later, and say so", () => {
    const other: PricedHolding = {
      values: cents([100_00, 104_00, 212_00]),
      netInvested: cents([90_00, 90_00, 190_00]),
      units: ["1", "1", "2"],
      prices: [],
    };
    const [first, second, tail] = marketValues([bought, other], DATES)?.stretches ?? [];
    // One day of four from 100,00 to 104,00.
    expect(first?.days[0]).toEqual({ time: time("2026-01-06"), cents: 202_00, priced: 1, held: 2, real: 0.5 });
    // Three days of five from 104,00 to 112,00, which is 212,00 without the 100,00 paid in.
    expect(second?.days[0]?.cents).toBe(105_00 + 108_80);
    // After the last statement it stays where it was.
    expect(tail?.days[0]?.cents).toBe(134_40 + 212_00);
  });

  it("follow a sale down to what it paid out, and hold nothing after it", () => {
    const sold: PricedHolding = {
      values: cents([100_00, null, null]),
      netInvested: cents([90_00, -20_00, -20_00]),
      units: ["10", undefined, undefined],
      prices: [
        [day("2026-01-07"), 10.6],
        [day("2026-01-12"), 10.5],
      ],
    };
    const stretches = marketValues([sold], DATES)?.stretches;
    expect(stretches).toHaveLength(1);
    expect(stretches?.[0]?.days.map((entry) => entry.cents)).toEqual([106_00]);
    const beside = marketValues([sold, { ...bought, prices: [[day("2026-01-07"), 10.2]] }], DATES);
    expect(beside?.stretches[0]?.days[0]).toMatchObject({ priced: 2, held: 2, real: 1 });
  });

  it("are missing where the shares are not known, and absent without any price", () => {
    expect(marketValues([{ ...bought, units: [undefined, undefined, undefined] }], DATES)).toBeNull();
    expect(marketValues([{ ...bought, prices: [] }], DATES)).toBeNull();
    expect(marketShares({ ...bought, prices: [] }, DATES)).toBeNull();
  });

  it("give one share's price as it was published, only while the fund was held", () => {
    const line = marketShares({ ...bought, values: cents([100_00, null, 132_00]) }, DATES);
    expect(line?.stretches.flatMap(({ days }) => days.map((entry) => Math.round(entry.cents)))).toEqual([
      1010, 1020, 1120,
    ]);
  });
});
