import { describe, expect, it } from "vitest";
import { isStatementUnits, sharePrice, sharePrices } from "./share-price";
import type { EuroCents } from "../values/money";
import type { IsoDate } from "../values/iso-date";

const cents = (value: number): EuroCents => value as EuroCents;
const day = (text: string): IsoDate => text as IsoDate;

describe("value per share", () => {
  it("divides the euro value by the units", () => {
    // 1,234.56 € over 100 units is 12.3456 € a share.
    expect(sharePrice(cents(123_456), "100")).toBe(12.3456);
    // 1,000.00 € over 80.5 units is 12.422360248... €, kept to six places.
    expect(sharePrice(cents(100_000), "80.5")).toBe(12.42236);
    // 10.00 € over 3 units is 3.333333... €.
    expect(sharePrice(cents(1_000), "3.000")).toBe(3.333333);
  });

  it("rounds half away from zero at the sixth place", () => {
    // 0.01 € over 8 units is 0.00125 € exactly.
    expect(sharePrice(cents(1), "8")).toBe(0.00125);
    // 0.01 € over 1,600,000 units is 0.00000000625 €, below half a millionth: zero.
    expect(sharePrice(cents(1), "1600000")).toBe(0);
    // 0.01 € over 20,000 units is 0.0000005 € exactly, half a millionth: rounds up.
    expect(sharePrice(cents(1), "20000")).toBe(0.000001);
  });

  it("gives no price without a positive number of units or value", () => {
    expect(sharePrice(cents(100), undefined)).toBeNull();
    expect(sharePrice(cents(100), "0")).toBeNull();
    expect(sharePrice(cents(100), "0.000")).toBeNull();
    expect(sharePrice(cents(100), "-1")).toBeNull();
    expect(sharePrice(cents(100), "1e3")).toBeNull();
    expect(sharePrice(cents(0), "10")).toBeNull();
  });

  it("follows the dates, leaving a gap wherever a statement has no units or the fund no value", () => {
    const dates = [day("2026-01-31"), day("2026-02-28"), day("2026-03-31"), day("2026-04-30")];
    const values = [cents(1_000_00), cents(1_100_00), null, cents(1_300_00)];
    const statements = [
      { date: day("2026-01-31"), units: { XS1: "100", XS2: "5" } },
      // February was typed by hand: it has no saved statement and so no units.
      { date: day("2026-03-31"), units: { XS1: "100" } },
      { date: day("2026-04-30"), units: { XS2: "7" } },
    ];
    expect(sharePrices(dates, values, "XS1", statements)).toEqual([10, null, null, null]);
    // April: 1,300.00 € over 7 units is 185.7142857... €.
    expect(sharePrices(dates, values, "XS2", statements)).toEqual([200, null, null, 185.714286]);
  });
});

describe("units read back from the device", () => {
  it("accepts a date and decimal texts", () => {
    expect(
      isStatementUnits({
        date: "2026-01-31",
        units: { XS1: "12.5", XS2: "3" },
      }),
    ).toBe(true);
    expect(isStatementUnits({ date: "2026-01-31", units: {} })).toBe(true);
    expect(isStatementUnits({ date: "2026-01-31", units: {}, costs: { XS1: "45.67" } })).toBe(true);
  });

  it("refuses anything else", () => {
    for (const value of [
      null,
      [],
      "2026-01-31",
      { date: "2026-02-30", units: {} },
      { date: 20260131, units: {} },
      { date: "2026-01-31", units: null },
      { date: "2026-01-31", units: [] },
      { date: "2026-01-31", units: { XS1: 12 } },
      { date: "2026-01-31", units: { XS1: "-1" } },
      { date: "2026-01-31", units: { XS1: "1,5" } },
      { date: "2026-01-31", units: {}, costs: { XS1: 45 } },
      { date: "2026-01-31", units: {}, costs: null },
    ])
      expect(isStatementUnits(value)).toBe(false);
  });
});
