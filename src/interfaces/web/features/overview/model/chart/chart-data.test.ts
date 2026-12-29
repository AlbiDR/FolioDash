import { describe, expect, it } from "vitest";
import { parseIsoDate, utcMidnight } from "../../../../../../core/values/iso-date";
import { euroAxisLabel, euroLabel, monthLabel, priceAxisLabel, priceLabel } from "./chart-data";
import { centsToEuros } from "../../../../../../core/values/money";

describe("chart axis text", () => {
  it("names a month by its short name and two-digit year, from a UTC time", () => {
    expect(monthLabel(Date.UTC(2026, 10, 15))).toBe("Nov 26");
    expect(monthLabel(Date.UTC(2027, 0, 1))).toBe("Jan 27");
  });

  it("returns no label for a time that is not a date", () => {
    expect(monthLabel(Number.NaN)).toBe("");
  });

  it("writes an amount in euros with Italian notation, rounded to the cent", () => {
    expect(euroLabel(1234.5)).toBe("1˙234,50€");
    expect(euroLabel(-0.004)).toBe("0,00€");
    expect(euroLabel(0.005)).toBe("0,01€");
  });

  it("returns no label for an amount that cannot be exact cents", () => {
    expect(euroLabel(Number.NaN)).toBe("");
    expect(euroLabel(1e300)).toBe("");
  });

  it("turns a date into the UTC time the chart plots, and cents into euros", () => {
    const date = parseIsoDate("2026-03-31");
    expect(date).not.toBeNull();
    if (date !== null) expect(utcMidnight(date)).toBe(Date.UTC(2026, 2, 31));
    expect(centsToEuros(null)).toBeNull();
    expect(centsToEuros(12345)).toBe(123.45);
  });
});

describe("euroAxisLabel", () => {
  it("keeps real zero, signs and Italian separators while abbreviating only the axis", () => {
    expect(euroAxisLabel(0)).toBe("0");
    expect(euroAxisLabel(-0)).toBe("0");
    expect(euroAxisLabel(125)).toBe("125");
    expect(euroAxisLabel(1250)).toBe("1,3k");
    expect(euroAxisLabel(-1250)).toBe("−1,3k");
    expect(euroAxisLabel(136078.49)).toBe("136,1k");
    expect(euroAxisLabel(1250000)).toBe("1,3M");
    expect(euroLabel(136078.49)).toContain("136˙078,49");
  });
  it("does not turn unavailable or non-finite data into a zero", () => {
    expect(euroAxisLabel(Number.NaN)).toBe("");
    expect(euroAxisLabel(Number.POSITIVE_INFINITY)).toBe("");
  });
});

it("moves an axis label to the next unit when rounding reaches it, and never prints a negative zero", () => {
  expect(euroAxisLabel(999_999)).toBe("1M");
  expect(euroAxisLabel(999_950)).toBe("1M");
  expect(euroAxisLabel(999_949)).toBe("999,9k");
  expect(euroAxisLabel(-999_999)).toBe("−1M");
  expect(euroAxisLabel(999_999_999)).toBe("1˙000M");
  expect(euroAxisLabel(999.6)).toBe("1k");
  expect(euroAxisLabel(-0.4)).toBe("0");
  expect(euroAxisLabel(1500)).toBe("1,5k");
});

describe("value per share text (FD-034)", () => {
  it("writes a price to four decimals, keeping at least the cents", () => {
    expect(priceLabel(12.3456)).toBe("12,3456€");
    expect(priceLabel(12.3)).toBe("12,30€");
    expect(priceLabel(12.34)).toBe("12,34€");
    expect(priceLabel(12.345)).toBe("12,345€");
    expect(priceLabel(1204.5)).toBe("1˙204,50€");
    // 0.123456 € rounds to 0.1235 €.
    expect(priceLabel(0.123456)).toBe("0,1235€");
    expect(priceLabel(-1.5)).toBe("−1,50€");
    expect(priceLabel(-0.00001)).toBe("0,00€");
    expect(priceLabel(Number.NaN)).toBe("");
  });

  it("gives every label of a narrow axis the decimals that keep its ticks apart", () => {
    const narrow = [12.34, 12.36, 12.4, 12.42, 12.44];
    expect(narrow.map((tick) => priceAxisLabel(tick, narrow))).toEqual(["12,34", "12,36", "12,40", "12,42", "12,44"]);
    const finer = [101.005, 101.01, 101.015];
    expect(finer.map((tick) => priceAxisLabel(tick, finer))).toEqual(["101,005", "101,010", "101,015"]);
    // Never past the four decimals a bank prints, and a wide axis keeps its short labels.
    expect(priceAxisLabel(12.00001, [12.00001, 12.00002])).toBe("12,0000");
    const wide = [165, 180, 190, 200, 210];
    expect(wide.map((tick) => priceAxisLabel(tick, wide))).toEqual(["165", "180", "190", "200", "210"]);
    expect([11.5, 12, 12.5].map((tick) => priceAxisLabel(tick, [11.5, 12, 12.5]))).toEqual(["11,5", "12", "12,5"]);
  });

  it("writes an axis price with up to two decimals below ten euros and one above", () => {
    expect(priceAxisLabel(11.5)).toBe("11,5");
    expect(priceAxisLabel(12)).toBe("12");
    expect(priceAxisLabel(9.25)).toBe("9,25");
    // Thousands are marked from four digits on, as in every amount beside the axis.
    expect(priceAxisLabel(1250)).toBe("1˙250");
    expect(priceAxisLabel(12500)).toBe("12˙500");
    expect(priceAxisLabel(0)).toBe("0");
    expect(priceAxisLabel(Number.POSITIVE_INFINITY)).toBe("");
  });
});
