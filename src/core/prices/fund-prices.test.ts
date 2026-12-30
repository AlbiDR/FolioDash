import { describe, expect, it } from "vitest";
import type { IsoDate } from "../values/iso-date";
import type { EuroCents } from "../values/money";
import {
  type PriceSeries,
  type StatedPrice,
  daysToArrive,
  mergedPrices,
  priceText,
  priceVerdict,
  soundPrices,
  statedCurrency,
} from "./fund-prices";

const day = (text: string): IsoDate => text as IsoDate;
const series = (...days: readonly (readonly [string, string])[]): PriceSeries =>
  days.map(([date, price]) => ({ date: day(date), price }));
const stated = (date: string, rest: Partial<StatedPrice>): StatedPrice => ({
  date: day(date),
  value: 0 as EuroCents,
  ...rest,
});

describe("an answer with prices", () => {
  it("keeps the days with a price above zero, exactly as written", () => {
    expect(
      soundPrices([
        [day("2026-03-02"), 12.345],
        [day("2026-03-03"), 0],
        [day("2026-03-04"), null],
        [day("2026-03-05"), 1e-7],
      ]),
    ).toEqual(series(["2026-03-02", "12.345"], ["2026-03-05", "0.0000001"]));
  });

  it.each([
    ["a day that is no date", [null, day("2026-03-03")]],
    ["the same day twice", [day("2026-03-03"), day("2026-03-03")]],
    ["days out of order", [day("2026-03-03"), day("2026-03-02")]],
  ])("is refused whole with %s", (_, dates) => {
    expect(soundPrices(dates.map((date) => [date, 10] as const))).toBeNull();
  });
});

describe("laying an answer over the saved prices", () => {
  const saved = series(["2026-03-02", "10"], ["2026-03-03", "11"]);
  it("changes nothing when the same prices come again, however they are written", () => {
    expect(mergedPrices(saved, series(["2026-03-03", "11.00"]))).toEqual({
      series: saved,
      added: 0,
      corrected: 0,
    });
  });
  it("replaces a corrected price, adds new days in order and never drops a saved one", () => {
    expect(mergedPrices(saved, series(["2026-03-01", "9"], ["2026-03-03", "11.5"]))).toEqual({
      series: series(["2026-03-01", "9"], ["2026-03-02", "10"], ["2026-03-03", "11.5"]),
      added: 1,
      corrected: 1,
    });
  });
});

describe("whether published prices belong to the fund on the statements", () => {
  const prices = series(
    ["2026-03-20", "12.29"],
    ["2026-03-26", "12.34"],
    ["2026-03-27", "12.41"],
    ["2026-04-02", "12.6"],
  );

  it("matches the last price before the statement, rounded to the decimals both have", () => {
    expect(priceVerdict(prices, [stated("2026-03-31", { price: "12.412", currency: "EUR" })])).toBe("matches");
  });
  it("matches a bank that leaves the last digits off instead of rounding", () => {
    const longer = series(["2026-03-20", "12.3011"], ["2026-03-27", "12.4186"], ["2026-03-31", "12.5279"]);
    const says = (price: string) => priceVerdict(longer, [stated("2026-03-31", { price })]);
    expect(says("12.418")).toBe("matches");
    expect(says("12.419")).toBe("matches");
    expect(says("12.417")).toBe("differs");
    expect(says("12.420")).toBe("differs");
  });
  it("differs when the statement names another price", () => {
    expect(priceVerdict(prices, [stated("2026-03-31", { price: "14.31" })])).toBe("differs");
  });
  it("lets one statement miss beside one that agrees, but not two", () => {
    const good = stated("2026-03-31", { price: "12.41" });
    const bad = stated("2026-04-02", { price: "13.99" });
    expect(priceVerdict(prices, [good, bad])).toBe("matches");
    expect(priceVerdict(prices, [good, bad, stated("2026-03-30", { price: "13.98" })])).toBe("differs");
  });
  it("cannot tell from a statement the prices do not reach, before or after", () => {
    expect(priceVerdict(prices, [stated("2026-04-05", { price: "13" })])).toBe("unconfirmed");
    expect(priceVerdict(prices, [stated("2025-12-31", { price: "13" })])).toBe("unconfirmed");
    expect(priceVerdict([], [stated("2026-03-31", { price: "12.41" })])).toBe("unconfirmed");
  });
  it("holds nothing against a statement whose price may be from before the first day known", () => {
    const early = stated("2026-03-25", { price: "12.27" });
    expect(priceVerdict(prices, [early])).toBe("unconfirmed");
    expect(priceVerdict(prices, [early, stated("2026-03-31", { price: "12.41" })])).toBe("matches");
  });
  it("uses the shares and the value when a typed statement names no price", () => {
    const typed = (value: number): StatedPrice => stated("2026-03-31", { units: "100.5", value: value as EuroCents });
    // 100.5 x 12.41 = 1247.205
    expect(priceVerdict(prices, [typed(124_721)])).toBe("matches");
    expect(priceVerdict(prices, [typed(124_720)])).toBe("matches");
    // Another value may only mean another currency, so it says nothing against the fund.
    expect(priceVerdict(prices, [typed(110_000)])).toBe("unconfirmed");
  });
  it("takes the currency from the latest statement that names one", () => {
    const list = [
      stated("2026-02-28", { currency: "USD" }),
      stated("2026-01-31", { currency: "EUR" }),
      stated("2026-03-31", {}),
    ];
    expect(statedCurrency(list)).toBe("USD");
    expect(statedCurrency([])).toBeNull();
  });
});

describe("how long a price took to arrive", () => {
  const saved = series(["2026-03-03", "10"]);
  const fresh = series(["2026-03-03", "10"], ["2026-03-04", "11"]);
  it("is known when the fund was also asked for the day before", () => {
    expect(daysToArrive(saved, fresh, day("2026-03-05"), day("2026-03-06"))).toBe(2);
  });
  it("is known when an earlier look on the same day did not find it", () => {
    expect(daysToArrive(saved, fresh, day("2026-03-05"), day("2026-03-05"))).toBe(1);
  });
  it("is not known after a longer pause, for the first answer or without a new day", () => {
    expect(daysToArrive(saved, fresh, day("2026-03-01"), day("2026-03-06"))).toBeNull();
    expect(daysToArrive([], fresh, null, day("2026-03-06"))).toBeNull();
    expect(daysToArrive([], fresh, day("2026-03-05"), day("2026-03-06"))).toBeNull();
    expect(daysToArrive(fresh, saved, day("2026-03-05"), day("2026-03-06"))).toBeNull();
    expect(daysToArrive(fresh, [], day("2026-03-05"), day("2026-03-06"))).toBeNull();
  });
});

it("reads a spreadsheet number back as a price, and nothing that is not above zero", () => {
  expect(priceText(12.41)).toBe("12.41");
  expect(priceText(0)).toBeNull();
  expect(priceText(-3)).toBeNull();
});
