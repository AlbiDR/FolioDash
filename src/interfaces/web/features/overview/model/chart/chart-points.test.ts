import { describe, expect, it } from "vitest";
import { type IsoDate, parseIsoDate } from "../../../../../../core/values/iso-date";
import { autoGranularity, hasSeveralPerMonth, pointIndexes } from "./chart-points";

function dates(...texts: string[]): IsoDate[] {
  return texts.map((text) => {
    const date = parseIsoDate(text);
    if (date === null) throw new Error("bad date");
    return date;
  });
}

describe("chart points", () => {
  it("gives weekly steps up to a year and monthly beyond", () => {
    expect(["3M", "6M", "YTD", "1Y"].map((range) => autoGranularity(range as never))).toEqual([
      "week",
      "week",
      "week",
      "week",
    ]);
    expect(["3Y", "All"].map((range) => autoGranularity(range as never))).toEqual(["month", "month"]);
  });

  it("offers the choice only when a month holds two or more statements", () => {
    expect(hasSeveralPerMonth(dates("2026-01-31", "2026-02-28", "2026-03-31"))).toBe(false);
    expect(hasSeveralPerMonth(dates("2026-01-31", "2026-02-10", "2026-02-28"))).toBe(true);
    expect(hasSeveralPerMonth([])).toBe(false);
  });

  it("takes the last statement of each month", () => {
    const list = dates("2026-01-05", "2026-01-20", "2026-01-31", "2026-02-10", "2026-03-02", "2026-03-30");
    expect(pointIndexes(list, 0, "month")).toEqual([2, 3, 5]);
  });

  it("takes the last statement of each Monday-to-Sunday week", () => {
    // 2026-03-02 is a Monday. Sunday 8 March and Monday 9 March fall in different weeks.
    const list = dates("2026-03-02", "2026-03-04", "2026-03-08", "2026-03-09", "2026-03-15", "2026-03-16");
    expect(pointIndexes(list, 0, "week")).toEqual([2, 4, 5]);
  });

  it("keeps every statement at daily steps and honours the start of the range", () => {
    const list = dates("2026-03-02", "2026-03-03", "2026-03-04");
    expect(pointIndexes(list, 0, "day")).toEqual([0, 1, 2]);
    expect(pointIndexes(list, 1, "day")).toEqual([1, 2]);
    expect(pointIndexes(list, 3, "day")).toEqual([]);
  });

  it("splits weeks across a year end and a leap day correctly", () => {
    // 2024-12-30 (Monday) to 2025-01-05 (Sunday) is one week; 2025-01-06 starts the next.
    expect(pointIndexes(dates("2024-12-30", "2025-01-02", "2025-01-05", "2025-01-06"), 0, "week")).toEqual([2, 3]);
    // 2024-02-26 (Monday) to 2024-03-03 (Sunday) spans the leap day in one week.
    expect(pointIndexes(dates("2024-02-26", "2024-02-29", "2024-03-03", "2024-03-04"), 0, "week")).toEqual([2, 3]);
  });

  it("always ends on the latest statement, whatever the step", () => {
    const list = dates("2026-01-05", "2026-01-20", "2026-02-10", "2026-02-12");
    for (const step of ["day", "week", "month"] as const) expect(pointIndexes(list, 0, step).at(-1)).toBe(3);
  });
});
