import { hasSeveralPerMonth } from "./chart-range";
import { describe, expect, it } from "vitest";
import { type IsoDate, parseIsoDate } from "../../../../../../core/values/iso-date";
import { autoGranularity, pageTarget } from "./chart-points";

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

  it("steps a week, a month or a year, clamping to the end of a shorter month", () => {
    const march31 = Date.UTC(2026, 2, 31);
    expect(pageTarget(march31, 1, "day")).toBe(Date.UTC(2026, 3, 7));
    expect(pageTarget(march31, -1, "day")).toBe(Date.UTC(2026, 2, 24));
    expect(pageTarget(march31, -1, "week")).toBe(Date.UTC(2026, 1, 28));
    expect(pageTarget(march31, 1, "week")).toBe(Date.UTC(2026, 3, 30));
    expect(pageTarget(Date.UTC(2024, 1, 29), 1, "month")).toBe(Date.UTC(2025, 1, 28));
    expect(pageTarget(Date.UTC(2026, 0, 15), -1, "month")).toBe(Date.UTC(2025, 0, 15));
  });
});
