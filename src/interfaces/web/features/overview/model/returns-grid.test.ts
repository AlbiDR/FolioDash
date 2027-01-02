import { describe, expect, it } from "vitest";
import { returnBand, returnsYears } from "./returns-grid";
import { reportingMonths } from "../../../../../core/statements/statement-labels";
import { date as day } from "../../../../../../tests/fixtures/ledger-builders";

const total = (year: number, percent: number | null, partial = false, firstMonth: number | null = 1) => ({
  year,
  percent,
  firstMonth,
  partial,
  to: day(`${String(year)}-12-31`),
});

describe("returns years", () => {
  const dates = [day("2025-11-15"), day("2025-12-15"), day("2026-01-15"), day("2026-02-15")];
  const input = {
    reportingMonths: reportingMonths(dates),
    changes: [null, 0.01, -0.02, 0.005],
    totals: [total(2025, 0.01, true, 12), total(2026, -0.015)],
    pending: null,
    currentYear: 2026,
  };

  it("runs newest first and takes each total from core, never from the cells", () => {
    const years = returnsYears(input);
    expect(years.map((year) => year.year)).toEqual([2026, 2025]);
    expect(years[0]?.total).toBe(-0.015);
    expect(years[1]?.total).toBe(0.01);
  });

  it("names only the current year Year to date and every other year by its year", () => {
    const years = returnsYears(input);
    expect(years[0]?.heading).toBe("Year to date");
    expect(years[1]?.heading).toBe("2025");
    expect(returnsYears({ ...input, currentYear: 2027 }).map((year) => year.heading)).toEqual(["2026", "2025"]);
  });

  it("keeps fixed calendar positions and leaves a half-year with no return out", () => {
    const [latest, earlier] = returnsYears(input);
    expect(latest?.halves).toHaveLength(1);
    expect(latest?.halves[0]?.map((cell) => cell.name)).toEqual([
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
    ]);
    expect(latest?.halves[0]?.map((cell) => cell.percent)).toEqual([-0.02, 0.005, null, null, null, null]);
    expect(earlier?.halves).toHaveLength(1);
    expect(earlier?.halves[0]?.[0]?.name).toBe("July");
    expect(earlier?.halves[0]?.[5]?.percent).toBe(0.01);
  });

  it("names the report of every month the history has, the first too, and of no other", () => {
    const [latest, earlier] = returnsYears(input);
    expect(latest?.halves[0]?.map((cell) => cell.report)).toEqual(["2026-01", "2026-02", null, null, null, null]);
    expect(earlier?.halves[0]?.slice(4).map((cell) => cell.report)).toEqual(["2025-11", "2025-12"]);
  });

  it("marks the month in progress", () => {
    const [latest] = returnsYears({ ...input, pending: 2026 * 12 + 1 });
    const cell = latest?.halves[0]?.[1];
    expect(cell?.pending).toBe(true);
    expect(cell?.name).toBe("February");
    expect(latest?.halves[0]?.[0]?.pending).toBe(false);
  });

  it("leaves out a year with no return, and has no years with none at all", () => {
    expect(returnsYears({ ...input, changes: [null, null, null, null] })).toEqual([]);
    expect(returnsYears({ ...input, changes: [null, null, 0.01, null] }).map((year) => year.year)).toEqual([2026]);
    expect(returnsYears({ ...input, reportingMonths: [], changes: [], totals: [] })).toEqual([]);
  });

  it("colours a move in four steps by its size alone, at 0,5, 1,5 and 3 percent", () => {
    expect([0.0049, 0.005, 0.0149, 0.015, 0.0299, 0.03, 0.2].map(returnBand)).toEqual([1, 2, 2, 3, 3, 4, 4]);
    expect(returnBand(-0.0149)).toBe(returnBand(0.0149));
    const [latest] = returnsYears(input);
    expect(latest?.halves[0]?.map((cell) => cell.band)).toEqual([3, 2, null, null, null, null]);
  });
});
