import { describe, expect, it } from "vitest";
import { expenseEntryStatus, isWorkday } from "../../../../core/expenses/work-expenses";
import { parseIsoDate } from "../../../../core/values/iso-date";
import { demoExpenses } from "./demo-expenses";

const on = (text: string) => {
  const date = parseIsoDate(text);
  if (date === null) throw new Error(`Invalid date: ${text}`);
  return demoExpenses(date);
};

describe("the sample workdays", () => {
  const days = on("2026-12-26");

  it("reach back over a year, on workdays before today, each date once and in order", () => {
    const dates = days.map((day) => day.date);
    expect(new Set(dates.map((date) => date.slice(0, 7))).size).toBeGreaterThan(12);
    expect(dates).toEqual([...new Set(dates)].sort());
    expect(dates.every(isWorkday)).toBe(true);
    expect((dates.at(-1) ?? "") < "2026-12-26").toBe(true);
  });

  it("look like use: time off, days at home, and a few days with something missing", () => {
    expect(days.filter((day) => day.date.startsWith("2026-08-1"))).toEqual([]);
    const partial = days.filter((day) => expenseEntryStatus(day.amounts).partial).length;
    expect(partial).toBeGreaterThan(1);
    expect(partial).toBeLessThan(days.length / 15);
    expect(days.filter((day) => day.amounts[0] === 0).length).toBeGreaterThan(days.length / 10);
  });

  it("say the same about a date whatever today is, past the newest days", () => {
    const later = new Map(on("2027-01-20").map((day) => [day.date, day.amounts]));
    for (const day of days.filter((item) => item.date > "2025-10-01" && item.date < "2026-11-20"))
      expect(later.get(day.date)).toEqual(day.amounts);
  });

  it("always show a day at home, a dinner and a day with something missing near the top", () => {
    for (const today of ["2026-12-26", "2026-08-31", "2027-02-10"]) {
      const newest = on(today).slice(-13);
      expect(newest.some((day) => expenseEntryStatus(day.amounts).partial)).toBe(true);
      expect(newest.some((day) => day.amounts[0] === 0)).toBe(true);
      expect(newest.some((day) => day.amounts[3] !== null)).toBe(true);
    }
  });
});
