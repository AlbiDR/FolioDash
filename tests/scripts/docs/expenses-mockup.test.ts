import { describe, expect, it } from "vitest";
import {
  DAYS,
  dayTotal,
  isComplete,
  PROJECTION,
  WEEK_TOTAL,
  YEAR,
} from "../../../scripts/docs/mockups/screens/expenses-mockup-data";
import { buildExpensesDesktop } from "../../../scripts/docs/mockups/screens/expenses-desktop-mockup";
import { buildExpensesPhone } from "../../../scripts/docs/mockups/screens/expenses-phone-mockup";

describe("the invented Expenses history", () => {
  it("adds up: the five categories make the year total", () => {
    expect(YEAR.categories.reduce((sum, cents) => sum + cents, 0)).toBe(YEAR.total);
    expect(DAYS.reduce((sum, day) => sum + dayTotal(day), 0)).toBe(YEAR.total);
  });

  it("averages complete days only and projects them over 261 weekdays", () => {
    const complete = DAYS.filter(isComplete);
    expect(YEAR.completeDays + YEAR.incompleteDays).toBe(YEAR.recordedDays);
    expect(YEAR.daily).toBeCloseTo(complete.reduce((sum, day) => sum + dayTotal(day), 0) / complete.length, 6);
    expect(PROJECTION).toBe(Math.round(YEAR.daily * 261));
  });

  it("shows this week's only recorded day as the week total", () => {
    expect(WEEK_TOTAL).toBe(DAYS[0] === undefined ? Number.NaN : dayTotal(DAYS[0]));
  });

  it("draws both pictures", () => {
    expect(buildExpensesDesktop().markup).toContain("Work expenses");
    expect(buildExpensesPhone().markup).toContain("Your averages");
  });
});
