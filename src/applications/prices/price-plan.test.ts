import { describe, expect, it } from "vitest";
import type { IsoDate } from "../../core/values/iso-date";
import type { EuroCents } from "../../core/values/money";
import {
  DOLLAR_RATE,
  EMPTY_PRICE_BOOK,
  type PriceBook,
  type PriceEntry,
  type PriceUse,
  looksLikeKey,
} from "./price-model";
import { describedBook, fundCoverage, lastPriceDay, priceRequests, rateRequest } from "./price-plan";
import type { PricedFund } from "./stated-prices";

const day = (text: string): IsoDate => text as IsoDate;
/** A Wednesday. */
const TODAY = day("2026-12-16");
/** What a free key has for one device. */
const REQUESTS_A_DAY = 18;
const NONE = { day: TODAY, count: 0, hour: null };
const fund = (code: string, rest: Partial<PricedFund> = {}): PricedFund => ({
  id: `id-${code}`,
  code,
  name: `Fund ${code}`,
  from: day("2024-01-31"),
  until: null,
  stated: [],
  ...rest,
});
const entry = (code: string, asked: string | null, rest: Partial<PriceEntry> = {}): PriceEntry => ({
  code,
  name: code,
  currency: null,
  held: true,
  since: day("2025-12-16"),
  asked: asked === null ? null : day(asked),
  corrected: 0,
  arrivals: [],
  refusal: null,
  ...rest,
});
const book = (...list: readonly (readonly [PriceEntry, string])[]): PriceBook => ({
  entries: list.map(([one]) => one),
  prices: Object.fromEntries(
    list.map(([one, last]) => [one.code, last === "" ? [] : [{ date: day(last), price: "10" }]]),
  ),
});
const asked = (funds: readonly PricedFund[], saved: PriceBook, use: PriceUse = NONE, hour = 6) =>
  priceRequests(funds, saved, use, TODAY, hour);

describe("what is asked for", () => {
  it("is the whole free year for a fund that was never asked for, or since it was bought", () => {
    const bought = fund("B", { from: day("2026-06-30") });
    expect(asked([fund("A"), bought], EMPTY_PRICE_BOOK).requests).toEqual([
      { code: "A", name: "Fund A", from: "2025-12-16", until: null },
      { code: "B", name: "Fund B", from: "2026-06-23", until: null },
    ]);
  });
  it("is what came since the last price, with two weeks again for corrections", () => {
    expect(asked([fund("A")], book([entry("A", "2026-12-14"), "2026-12-11"])).requests[0]?.from).toBe("2026-11-27");
  });
  it("covers a long absence in one request", () => {
    expect(asked([fund("A")], book([entry("A", "2026-05-04"), "2026-05-01"])).requests[0]?.from).toBe("2026-04-17");
  });
  it("is nothing when the last weekday is there, or when it was asked for today", () => {
    expect(asked([fund("A")], book([entry("A", "2026-12-14"), "2026-12-15"])).requests).toEqual([]);
    expect(asked([fund("A")], book([entry("A", TODAY), "2026-12-01"])).requests).toEqual([]);
  });
  it("starts again from the beginning when an older statement was added", () => {
    const saved = book([entry("A", "2026-12-14", { since: day("2026-08-01") }), "2026-12-14"]);
    expect(asked([fund("A")], saved).requests[0]?.from).toBe("2025-12-16");
  });
  it("leaves out a fund without an ISIN and one that was closed before the free year", () => {
    expect(
      asked([fund("A", { code: null }), fund("B", { until: day("2025-06-30") })], EMPTY_PRICE_BOOK).requests,
    ).toEqual([]);
  });
  it("ends with the day a fund was closed, and then is done with it", () => {
    const closed = fund("A", { until: day("2026-06-30") });
    expect(asked([closed], EMPTY_PRICE_BOOK).requests[0]).toMatchObject({
      until: "2026-06-30",
    });
    expect(asked([closed], book([entry("A", "2026-07-20"), "2026-06-26"])).requests).toEqual([]);
    expect(asked([closed], book([entry("A", "2026-07-01"), "2026-06-26"])).requests).toHaveLength(1);
  });
  it("stops before the day's limit, and the funds that waited longest go first", () => {
    const many = Array.from({ length: 25 }, (_, index) => fund(`F${String(index)}`));
    const first = asked(many, EMPTY_PRICE_BOOK);
    expect([first.requests.length, first.waiting]).toEqual([REQUESTS_A_DAY, 7]);
    const saved = book([entry("A", "2026-12-14"), "2026-12-11"], [entry("B", "2026-12-10"), "2026-12-09"]);
    const both = asked([fund("A"), fund("B"), fund("C")], saved, {
      day: TODAY,
      count: REQUESTS_A_DAY - 2,
      hour: null,
    });
    expect(both.requests.map(({ code }) => code)).toEqual(["C", "B"]);
    expect(both.waiting).toBe(1);
    expect(asked([fund("A")], saved, { day: day("2026-12-15"), count: 18, hour: 23 }).requests).toHaveLength(1);
  });
  it.each([
    ["2026-12-16", "2026-12-15"],
    ["2026-12-14", "2026-12-11"],
    ["2026-12-13", "2026-12-11"],
    ["2026-12-12", "2026-12-11"],
  ])("on %s expects prices up to %s", (today, last) => {
    expect(lastPriceDay(day(today))).toBe(last);
  });
});

it("takes the whole allowance of a paid key, less what is spared, and says when a day was too short", () => {
  const many = Array.from({ length: 25 }, (_, index) => fund(`F${String(index)}`));
  expect(priceRequests(many, EMPTY_PRICE_BOOK, NONE, TODAY, 6)).toMatchObject({ waiting: 7, short: true });
  const paid = priceRequests(many, EMPTY_PRICE_BOOK, NONE, TODAY, 6, 100_000);
  expect([paid.requests.length, paid.waiting, paid.short]).toEqual([25, 0, false]);
});

describe("a price that was not there yet", () => {
  const night = { day: TODAY, count: 4, hour: 1 };
  const late = book([entry("A", TODAY), "2026-12-14"], [entry("B", TODAY), "2026-12-15"]);
  const codes = (...rest: Parameters<typeof asked>): string[] => asked(...rest).requests.map(({ code }) => code);
  it("is asked for again later the same day, and only for the funds that miss it", () => {
    expect(codes([fund("A"), fund("B")], late, night, 9)).toEqual(["A"]);
  });
  it("is left alone in the night and shortly after the last look", () => {
    expect(codes([fund("A")], late, night, 7)).toEqual([]);
    expect(codes([fund("A")], late, { ...night, hour: 9 }, 11)).toEqual([]);
    expect(codes([fund("A")], late, { ...night, hour: 9 }, 12)).toEqual(["A"]);
  });
  it("comes after every fund's first request, and only from what the day has left", () => {
    const both = [fund("A"), fund("NEW")];
    expect(codes(both, late, night, 14)).toEqual(["NEW", "A"]);
    const one = asked(both, late, { ...night, count: REQUESTS_A_DAY - 1 }, 14);
    expect([one.requests.map(({ code }) => code), one.waiting]).toEqual([["NEW"], 0]);
  });
  it("is not asked for twice where the service never had a price, or the fund was closed", () => {
    const saved = book([entry("A", TODAY), ""], [entry("B", TODAY), "2026-12-01"]);
    expect(codes([fund("A"), fund("B", { until: day("2026-12-10") })], saved, night, 14)).toEqual([]);
  });
});

describe("the dollar rate", () => {
  const dollars = [
    {
      date: day("2026-01-31"),
      value: 0 as EuroCents,
      price: "10",
      currency: "USD",
    },
  ];
  it("is asked for only with a fund in dollars, from the first of them on", () => {
    expect(rateRequest([fund("A")], EMPTY_PRICE_BOOK, TODAY)).toBeNull();
    const funds = [
      fund("A", { stated: dollars, from: day("2026-08-31") }),
      fund("B", { stated: dollars, from: day("2026-04-30") }),
    ];
    expect(rateRequest(funds, EMPTY_PRICE_BOOK, TODAY)).toMatchObject({
      code: DOLLAR_RATE,
      from: "2026-04-23",
      until: null,
    });
  });
});

describe("what is said of the prices", () => {
  const at = (price: string, currency = "EUR", date = "2026-12-11") => [
    { date: day(date), value: 0 as EuroCents, price, currency },
  ];
  const newest = book(
    [entry("GOOD", TODAY), "2026-12-11"],
    [entry("BAD", TODAY), "2026-12-14"],
    [entry("EMPTY", TODAY), ""],
    [entry("POUNDS", TODAY), "2026-12-15"],
    [entry("SOLD", TODAY), "2026-12-11"],
  );
  // Known from well before its statement, so a difference counts.
  const early = { date: day("2026-12-01"), price: "10" };
  const saved: PriceBook = {
    ...newest,
    prices: { ...newest.prices, BAD: [early, ...(newest.prices["BAD"] ?? [])] },
  };
  const funds = [
    fund("GOOD", { stated: at("10") }),
    fund("BAD", { stated: at("99", "EUR", "2026-12-14") }),
    fund("EMPTY"),
    fund("POUNDS", { stated: at("10", "OTHER") }),
    fund("SOLD", { stated: at("10"), until: day("2026-12-11") }),
    fund("NAMED", { code: null }),
  ];
  it("tells which held funds a statement confirms, and gives a reason for each one left out", () => {
    const states = fundCoverage(funds, saved).map(({ id, last, state }) => [id, last, state]);
    expect(states).toEqual([
      ["id-GOOD", "2026-12-11", "used"],
      ["id-BAD", "2026-12-14", "differs"],
      ["id-EMPTY", null, "missing"],
      ["id-POUNDS", "2026-12-15", "currency"],
      ["id-NAMED", null, "missing"],
    ]);
    expect(fundCoverage([fund("NEW")], EMPTY_PRICE_BOOK)[0]?.state).toBe("waiting");
  });
  it("writes the same to the file, beside each fund's state", () => {
    const written = describedBook(saved, funds).entries.map(({ code, held, refusal, currency }) => [
      code,
      held,
      refusal,
      currency,
    ]);
    expect(written).toEqual([
      ["GOOD", true, null, "EUR"],
      ["BAD", true, "differs", "EUR"],
      ["EMPTY", true, "missing", null],
      ["POUNDS", true, "currency", "OTHER"],
      ["SOLD", false, null, "EUR"],
    ]);
  });
});

it("knows a key from something else that was pasted", () => {
  expect(looksLikeKey("66b1f0c2a94d7.81530426")).toBe(true);
  for (const wrong of ["", "short", "my eodhd password", "https://eodhd.com/key"])
    expect(looksLikeKey(wrong)).toBe(false);
});
