import { expect, it } from "vitest";
import { type IsoDate, utcMidnight } from "../../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../../core/values/money";
import { fundPoints } from "./fund-lines";
import type { OverviewFund, OverviewModel } from "../overview-model";

const at = (date: string): number => utcMidnight(date as IsoDate);
const cents = (...list: number[]) => list as EuroCents[];
const day = (date: string, value: number) => ({ time: at(date), cents: value, priced: 1, held: 1 });
const DATES = ["2026-11-30", "2026-12-15"] as IsoDate[];
const LATEST = { value: 1040, netInvested: 900 };
const model = {
  dates: DATES,
  now: { date: "2026-12-29", market: { priced: 1, held: 1 } },
} as unknown as OverviewModel;
const fund = (invested: EuroCents[], prices = true) =>
  ({
    isin: "XSDEMO",
    status: "active",
    values: cents(1000, 1010),
    netInvested: invested,
    latest: LATEST,
    ...(prices
      ? {
          marketValue: {
            sharesKept: [true, true],
            stretches: [
              {
                start: at("2026-11-30"),
                end: at("2026-12-15"),
                days: [day("2026-12-04", 1002), day("2026-12-09", 1005)],
              },
              { start: at("2026-12-15"), end: null, days: [day("2026-12-22", 1020), day("2026-12-29", 1040)] },
            ],
          },
        }
      : {}),
  }) as unknown as OverviewFund;
const text = (points: readonly { readonly time: number; readonly value: number | null }[]) =>
  points.map(({ time, value }) => [new Date(time).toISOString().slice(5, 10), value]);

it("draws a week that holds no statement from its prices", () => {
  const window = { from: "2026-12-22" as IsoDate, start: 0 };
  const lines = fundPoints(model, fund(cents(900, 900)), window, "day", true);
  expect(text(lines.value)).toEqual([
    ["12-22", 10.2],
    ["12-29", 10.4],
  ]);
  expect(text(lines.invested)).toEqual([
    ["12-22", 9],
    ["12-29", 9],
  ]);
});

it("begins a longer range on the first price inside it, and then keeps to the statements", () => {
  const window = { from: "2026-12-03" as IsoDate, start: 0 };
  const lines = fundPoints(model, fund(cents(900, 900)), window, "day", false);
  expect(text(lines.value).map(([date]) => date)).toEqual(["12-04", "12-15", "12-29"]);
});

it("draws no net invested on a day before a statement that moved money", () => {
  const window = { from: "2026-12-03" as IsoDate, start: 0 };
  const lines = fundPoints(model, fund(cents(800, 900)), window, "day", false);
  expect(text(lines.value)[0]).toEqual(["12-04", 10.02]);
  expect(text(lines.invested).map(([date]) => date)).toEqual(["12-15", "12-29"]);
});

it("keeps every statement, without prices, for the whole history", () => {
  const lines = fundPoints(
    { ...model, now: null },
    fund(cents(900, 900), false),
    { from: null, start: 0 },
    "day",
    false,
  );
  expect(text(lines.value)).toEqual([
    ["11-30", 10],
    ["12-15", 10.1],
  ]);
});

it("says which points are published prices, so each has the dot of one", () => {
  const window = { from: "2026-12-01" as IsoDate, start: 1 };
  const { value } = fundPoints(model, fund(cents(900, 900)), window, "day", true);
  expect(value.map(({ time, detail }) => [new Date(time).toISOString().slice(5, 10), detail])).toEqual([
    ["12-04", "Market"],
    ["12-09", "Market"],
    ["12-15", undefined],
    ["12-22", "Market"],
    ["12-29", "Market"],
  ]);
});
