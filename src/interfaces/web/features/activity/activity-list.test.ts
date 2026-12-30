import { describe, expect, it } from "vitest";
import { date, euros, syntheticIsin } from "../../../../../tests/fixtures/ledger-builders";
import type { ExpenseDay } from "../../../../core/expenses/work-expenses";
import type { FundEntry } from "../../../../core/portfolio/entries/fund-entries";
import {
  activityGroups,
  activityList,
  activityMonths,
  listSort,
  parseActivityShow,
  type ActivityQuery,
} from "./activity-list";
import { fullWords } from "../../shared/ui/words/length-stages";

const day = (text: string, lunch: number | null): ExpenseDay => ({
  date: date(text),
  amounts: [euros(2.4), lunch === null ? null : euros(lunch), euros(2.4), null, null],
  revision: text,
});
const DAYS = [day("2026-10-12", 7), day("2026-10-13", null), day("2026-11-09", 9), day("2026-11-17", 9)];

const entry = (name: string, at: string, month: string, cents: number, way: FundEntry["direction"]): FundEntry => ({
  isin: syntheticIsin(name.toUpperCase().slice(0, 4)),
  name,
  date: date(at),
  month: date(month),
  direction: way,
  cents: euros(cents),
  action: "Keep",
});
// The statement of 1 November closes October.
const ENTRIES = [
  entry("Gold", "2026-09-30", "2026-09-01", 100, "paid"),
  entry("World", "2026-11-01", "2026-10-01", 500, "paid"),
  entry("Gold", "2026-11-01", "2026-10-01", 1234.56, "received"),
];

const ALL: ActivityQuery = { show: "all", status: "all", month: "", query: "", sort: "newest", amountsHidden: false };
const list = (options: Partial<ActivityQuery> = {}): ReturnType<typeof activityList> =>
  activityList(DAYS, ENTRIES, { ...ALL, ...options });
const outline = (options: Partial<ActivityQuery> = {}): unknown[] =>
  activityGroups(list(options).items).map((group) => [
    fullWords(group.title),
    group.items.map((item) =>
      item.kind === "entry" ? item.entry.name : item.kind === "month" ? `${String(item.days)} days` : item.row.day.date,
    ),
  ]);

describe("everything together", () => {
  it("stands by month, newest first: the funds, then the month's expenses as one row", () => {
    expect(outline()).toEqual([
      ["November 2026", ["2 days"]],
      ["October 2026", ["World", "Gold", "2 days"]],
      ["September 2026", ["Gold"]],
    ]);
    expect(outline({ sort: "oldest" })).toEqual([
      ["September 2026", ["Gold"]],
      ["October 2026", ["World", "Gold", "2 days"]],
      ["November 2026", ["2 days"]],
    ]);
  });

  it("says of a month of expenses what its days add up to and how many are incomplete", () => {
    expect(list({ month: "2026-10" }).items.find((item) => item.kind === "month")).toMatchObject({
      days: 2,
      incomplete: 1,
      total: euros(16.6),
    });
  });

  it("is never ordered by size, and ignores the status of a single day", () => {
    expect(listSort({ ...ALL, sort: "largest" })).toBe("newest");
    expect(outline({ sort: "largest" })).toEqual(outline());
    expect(outline({ status: "partial" })).toEqual(outline());
  });
});

describe("one kind", () => {
  it("lists only the entries, or only the days by week", () => {
    expect(outline({ show: "portfolio" })).toEqual([
      ["October 2026", ["World", "Gold"]],
      ["September 2026", ["Gold"]],
    ]);
    expect(outline({ show: "expenses" })).toEqual([
      ["Week of Monday 16 November", ["2026-11-17"]],
      ["Week of Monday 9 November", ["2026-11-09"]],
      ["Week of Monday 12 October", ["2026-10-13", "2026-10-12"]],
    ]);
    expect(outline({ show: "expenses", status: "partial" })).toEqual([["Week of Monday 12 October", ["2026-10-13"]]]);
  });

  it("orders the entries by size only while the sizes can be seen", () => {
    const names = (amountsHidden: boolean): string[] =>
      list({ show: "portfolio", sort: "largest", amountsHidden }).entries.map((one) => `${one.name} ${one.direction}`);
    expect(names(false)).toEqual(["Gold received", "World paid", "Gold paid"]);
    expect(names(true)).toEqual(["World paid", "Gold received", "Gold paid"]);
  });
});

describe("search and month", () => {
  const found = (query: string, amountsHidden = false): string[] =>
    list({ show: "portfolio", query, amountsHidden }).entries.map((one) => `${one.name} ${one.date}`);

  it("finds an entry by its fund, its dates and its amount", () => {
    expect(found("gold")).toEqual(["Gold 2026-11-01", "Gold 2026-09-30"]);
    expect(found("1 november")).toEqual(["World 2026-11-01", "Gold 2026-11-01"]);
    expect(found("october")).toEqual(["World 2026-11-01", "Gold 2026-11-01"]);
    expect(found("1234")).toEqual(["Gold 2026-11-01"]);
  });

  it("while amounts are hidden, finds nothing by its amount", () => {
    expect(found("1234", true)).toEqual([]);
    expect(found("gold", true)).toHaveLength(2);
  });

  it("takes a month from the statement's own month, and counts only the days a search finds", () => {
    expect(outline({ month: "2026-10" })).toEqual([["October 2026", ["World", "Gold", "2 days"]]]);
    expect(outline({ query: "12 oct" })).toEqual([["October 2026", ["1 days"]]]);
  });

  it("offers the months that hold something of what is shown", () => {
    const months = (show: ActivityQuery["show"]): string[] => activityMonths(DAYS, ENTRIES, show).map((one) => one.key);
    expect(months("all")).toEqual(["2026-11", "2026-10", "2026-09"]);
    expect(months("portfolio")).toEqual(["2026-10", "2026-09"]);
    expect(months("expenses")).toEqual(["2026-11", "2026-10"]);
    expect(activityMonths([{ ...day("2026-08-03", 1), amounts: [null, null, null, null, null] }], [], "all")).toEqual(
      [],
    );
  });

  it("falls back to everything for a view it does not know", () => {
    expect(parseActivityShow("portfolio")).toBe("portfolio");
    expect(parseActivityShow("cash")).toBe("all");
  });
});
