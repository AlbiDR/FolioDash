import { describe, expect, it } from "vitest";
import {
  EMPTY_EXPENSE_AMOUNTS,
  parseExpenseAmounts,
  sumExpenseDays,
  type ExpenseAmounts,
  type ExpenseDay,
} from "../../../../core/expenses/work-expenses";
import { parseIsoDate, type IsoDate } from "../../../../core/values/iso-date";
import {
  activityRows,
  activityTotals,
  parseActivitySort,
  parseActivityStatus,
  shownSort,
  type ActivityOptions,
} from "./activity-model";

// Synthetic days in cents. 2026-11-09 is a Monday.
function isoDate(text: string): IsoDate {
  const date = parseIsoDate(text);
  if (date === null) throw new Error(`Invalid fixture date: ${text}`);
  return date;
}

function amountsOf(values: readonly (number | null)[]): ExpenseAmounts {
  const parsed = parseExpenseAmounts(values);
  if (parsed === null) throw new Error(`Invalid fixture amounts: ${JSON.stringify(values)}`);
  return parsed;
}

function day(date: string, values: readonly (number | null)[]): ExpenseDay {
  return { date: isoDate(date), amounts: amountsOf(values), revision: `synthetic:${date}` };
}

const DAYS: readonly ExpenseDay[] = [
  day("2026-11-09", [24000, 70000, 24000, null, null]),
  day("2026-11-10", [24000, null, 24000, null, null]),
  day("2026-11-11", [0, 0, 0, null, null]),
  day("2026-11-12", EMPTY_EXPENSE_AMOUNTS),
  day("2026-11-13", [24000, 85000, null, 120000, null]),
  day("2026-10-30", [24000, null, null, null, null]),
];

const ALL: ActivityOptions = { status: "all", month: "", query: "", sort: "newest", amountsHidden: false };

function datesOf(options: Partial<ActivityOptions>): string[] {
  return activityRows(DAYS, { ...ALL, ...options }).map((row) => row.day.date);
}

describe("activityRows", () => {
  it("keeps only days with at least one recorded amount, newest first by default", () => {
    expect(datesOf({})).toEqual(["2026-11-13", "2026-11-11", "2026-11-10", "2026-11-09", "2026-10-30"]);
  });

  it("filters to complete or partial days without filling any gap", () => {
    expect(datesOf({ status: "complete" })).toEqual(["2026-11-13", "2026-11-11", "2026-11-09"]);
    expect(datesOf({ status: "partial" })).toEqual(["2026-11-10", "2026-10-30"]);
  });

  it("reports the missing required categories of a partial day", () => {
    const rows = activityRows(DAYS, { ...ALL, status: "partial" });
    expect(rows.find((row) => row.day.date === "2026-11-10")?.missing).toEqual([1]);
    expect(rows.find((row) => row.day.date === "2026-10-30")?.missing).toEqual([1, 2]);
    expect(rows.every((row) => !row.complete)).toBe(true);
  });

  it("filters by calendar month", () => {
    expect(datesOf({ month: "2026-10" })).toEqual(["2026-10-30"]);
    expect(datesOf({ month: "2026-11" })).toHaveLength(4);
  });

  it("searches dates, category names and amounts, case-insensitively", () => {
    // 2026-11-11 records a zero Lunch, so the category is present on that day even though its amount is nil.
    expect(datesOf({ query: "  LUNCH " })).toEqual(["2026-11-13", "2026-11-11", "2026-11-09"]);
    // Search reads the label as shown, day first: `Tue 10 Nov`, and the long form, `10 November 2026`.
    expect(datesOf({ query: "10 nov" })).toEqual(["2026-11-10"]);
    expect(datesOf({ query: "10 november" })).toEqual(["2026-11-10"]);
    expect(datesOf({ query: "2026-10" })).toEqual(["2026-10-30"]);
    expect(datesOf({ query: "1.180,00" })).toEqual(["2026-11-09"]);
    for (const query of ["1180", "1180,00", "1 180", "1.18"]) expect(datesOf({ query })).toEqual(["2026-11-09"]);
    expect(datesOf({ query: "no such shop" })).toEqual([]);
  });

  it("sorts oldest first and largest first", () => {
    expect(datesOf({ sort: "oldest" })).toEqual(["2026-10-30", "2026-11-09", "2026-11-10", "2026-11-11", "2026-11-13"]);
    expect(datesOf({ sort: "largest" })).toEqual([
      "2026-11-13",
      "2026-11-09",
      "2026-11-10",
      "2026-10-30",
      "2026-11-11",
    ]);
  });
});

describe("hidden amounts", () => {
  it("while amounts are hidden, finds no day by its amount and never orders by size", () => {
    expect(datesOf({ query: "1.180,00", amountsHidden: true })).toEqual([]);
    expect(datesOf({ query: "lunch", amountsHidden: true })).toEqual(["2026-11-13", "2026-11-11", "2026-11-09"]);
    expect(datesOf({ sort: "largest", amountsHidden: true })).toEqual(datesOf({ sort: "newest" }));
    expect(shownSort("largest", true)).toBe("newest");
    expect(shownSort("oldest", true)).toBe("oldest");
    expect(shownSort("largest", false)).toBe("largest");
  });
});

describe("activityTotals", () => {
  it("uses the canonical expense totals of the rows shown, with partial days counted apart", () => {
    const rows = activityRows(DAYS, ALL);
    const totals = activityTotals(rows);
    expect(totals.total).toBe(419000);
    expect(totals.completeDays).toBe(3);
    expect(totals.partialDays).toBe(2);
    expect(totals.total).toBe(sumExpenseDays(rows.map((row) => row.day)));
  });

  it("totals nothing for an empty view", () => {
    const totals = activityTotals(activityRows(DAYS, { ...ALL, query: "no such shop" }));
    expect(totals.total).toBe(0);
    expect(totals.completeDays).toBe(0);
  });
});

describe("option parsing", () => {
  it("falls back to the default for unknown values", () => {
    expect(parseActivityStatus("complete")).toBe("complete");
    expect(parseActivityStatus("refunds")).toBe("all");
    expect(parseActivitySort("largest")).toBe("largest");
    expect(parseActivitySort("random")).toBe("newest");
  });
});
