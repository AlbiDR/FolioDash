import { describe, expect, it } from "vitest";
import { date, euros } from "../../../../../tests/fixtures/ledger-builders";
import { expenseReport, type ExpenseDay } from "../../../../core/expenses/work-expenses";
import { expenseReportFor } from "./expense-reports";

const TODAY = date("2026-11-04");
const day = (at: string, lunch: number): ExpenseDay => ({
  date: date(at),
  amounts: [euros(2), euros(lunch), euros(2), null, null],
  revision: at,
});
const DAYS = [day("2025-11-04", 5), day("2026-11-02", 6), day("2026-11-03", 7)];

describe("expenseReportFor", () => {
  it("is the calculated report, and the same one while nothing it depends on changes", () => {
    const report = expenseReportFor(DAYS, 2026, TODAY, "completed-periods");
    expect(report).toEqual(expenseReport(DAYS, 2026, TODAY, "completed-periods"));
    expect(expenseReportFor(DAYS, 2026, TODAY, "completed-periods")).toBe(report);
  });

  it("is another report for another year, date or way of averaging", () => {
    const earlier = date("2026-11-02");
    for (const [year, today, policy] of [
      [2025, TODAY, "completed-periods"],
      [2026, earlier, "completed-periods"],
      [2026, TODAY, "typical-periods"],
    ] as const)
      expect(expenseReportFor(DAYS, year, today, policy)).toEqual(expenseReport(DAYS, year, today, policy));
    expect(expenseReportFor(DAYS, 2026, earlier, "completed-periods").totalYearly).toBe(euros(10));
  });

  it("holds no old total after a save, which makes another list of days", () => {
    expect(expenseReportFor(DAYS, 2026, TODAY, "completed-periods").totalYearly).toBe(euros(21));
    const saved = [...DAYS.slice(0, 2), day("2026-11-03", 17)];
    expect(expenseReportFor(saved, 2026, TODAY, "completed-periods").totalYearly).toBe(euros(31));
  });
});
