import { describe, expect, it } from "vitest";
import { type IsoDate, parseIsoDate } from "../../../../../../core/values/iso-date";
import {
  autoGranularity,
  hasSeveralPerMonth,
  pageTarget,
  pointBuckets,
  pointIndexes,
  steppedEndpoints,
} from "./chart-points";

function dates(...texts: string[]): IsoDate[] {
  return texts.map((text) => {
    const date = parseIsoDate(text);
    if (date === null) throw new Error("bad date");
    return date;
  });
}

describe("chart points", () => {
  it("gives daily steps for a month or a quarter, weekly up to a year and monthly beyond", () => {
    expect(["1M", "3M"].map((range) => autoGranularity(range as never))).toEqual(["day", "day"]);
    expect(["6M", "YTD", "1Y"].map((range) => autoGranularity(range as never))).toEqual(["week", "week", "week"]);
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

describe("point buckets and page steps", () => {
  it("counts the statements a week stands for and gives their lowest, highest and closing values", () => {
    const list = dates("2026-03-02", "2026-03-04", "2026-03-06", "2026-03-09", "2026-03-11");
    const values = [100, 90, 110, 120, 115];
    const buckets = pointBuckets(list, values, 0, "week");
    expect(buckets).toEqual([
      { index: 2, label: "Week of 2 Mar", count: 3, low: 90, high: 110, close: 110 },
      { index: 4, label: "Week of 9 Mar", count: 2, low: 115, high: 120, close: 115 },
    ]);
  });

  it("names a month and counts only from the start of the range", () => {
    const list = dates("2026-01-10", "2026-01-31", "2026-02-02", "2026-02-27");
    const values = [1, 2, 3, 4];
    expect(pointBuckets(list, values, 1, "month")).toEqual([
      { index: 1, label: "January 2026", count: 1, low: 2, high: 2, close: 2 },
      { index: 3, label: "February 2026", count: 2, low: 3, high: 4, close: 4 },
    ]);
  });

  it("describes only buckets whose closing statement has a value, as the chart draws no point for the others", () => {
    const list = dates("2026-03-02", "2026-03-03", "2026-03-10");
    // The first week closes on a statement with no value and the second has none at all.
    expect(pointBuckets(list, [5, null, null], 0, "week")).toEqual([]);
    expect(pointBuckets(list, [5, null, 7], 0, "week").map((bucket) => bucket.close)).toEqual([7]);
  });

  it("steps a week, a month or a year, clamping to the end of a shorter month", () => {
    const march31 = Date.UTC(2026, 2, 31);
    expect(pageTarget(march31, 1, "day")).toBe(Date.UTC(2026, 3, 7));
    expect(pageTarget(march31, -1, "day")).toBe(Date.UTC(2026, 2, 24));
    expect(pageTarget(march31, -1, "week")).toBe(Date.UTC(2026, 1, 28));
    expect(pageTarget(march31, 1, "week")).toBe(Date.UTC(2026, 3, 30));
    expect(pageTarget(Date.UTC(2024, 1, 29), 1, "month")).toBe(Date.UTC(2025, 1, 28));
    expect(pageTarget(Date.UTC(2026, 0, 15), -1, "month")).toBe(Date.UTC(2025, 0, 15));
  });

  it("carries a point's cash and link state across every statement it stands for", () => {
    const list = dates("2026-03-02", "2026-03-04", "2026-03-09", "2026-03-11");
    const endpoints = [
      { time: 0, cashUnmoved: true, breakBefore: false },
      { time: 1, cashUnmoved: true, breakBefore: false },
      { time: 2, cashUnmoved: true, breakBefore: false },
      { time: 3, cashUnmoved: false, breakBefore: true },
    ];
    const stepped = steppedEndpoints(endpoints, 0, pointIndexes(list, 0, "week"));
    expect(stepped.map((endpoint) => endpoint.time)).toEqual([1, 3]);
    expect(stepped.map((endpoint) => endpoint.cashUnmoved)).toEqual([true, false]);
    expect(stepped.map((endpoint) => endpoint.breakBefore)).toEqual([false, true]);
    // One moved statement inside a point means the money is not known to be unmoved across it.
    const moved = steppedEndpoints(
      [endpoints[0], { ...endpoints[1], cashUnmoved: false }, ...endpoints.slice(2)].filter(
        (endpoint): endpoint is (typeof endpoints)[number] => endpoint !== undefined,
      ),
      0,
      [1, 3],
    );
    expect(moved[0]?.cashUnmoved).toBe(false);
  });
});
