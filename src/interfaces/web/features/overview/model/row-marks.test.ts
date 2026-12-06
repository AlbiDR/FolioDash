import { describe, expect, it } from "vitest";
import { RANKED_ROWS, displayedHundredths, rankedFigures, rowMarks } from "./row-marks";

describe("row marks", () => {
  it("marks the largest and smallest figures by position", () => {
    const marks = rowMarks([1, 5, -2, 3]);
    expect([...marks.best]).toEqual([1]);
    expect([...marks.worst]).toEqual([2]);
  });

  it("ignores missing figures and never lets one win", () => {
    const marks = rowMarks([null, 4, null, 9, 1]);
    expect([...marks.best]).toEqual([3]);
    expect([...marks.worst]).toEqual([4]);
  });

  it("marks every month that shares the best or worst figure", () => {
    const marks = rowMarks([2, 7, 7, 2, 4]);
    expect([...marks.best]).toEqual([1, 2]);
    expect([...marks.worst]).toEqual([0, 3]);
  });

  it("marks nothing when fewer than three figures exist or they are all equal", () => {
    expect(rowMarks([1, 9, null]).best.size).toBe(0);
    expect(rowMarks([null, null, null, null]).worst.size).toBe(0);
    expect(rowMarks([3, 3, 3]).best.size).toBe(0);
  });

  it("compares percentages as displayed, so identical readings are marked together", () => {
    expect(displayedHundredths(0.00601)).toBe(displayedHundredths(0.00604));
    expect(displayedHundredths(-0.00005)).toBe(-1);
    expect(displayedHundredths(0.00004)).toBe(0);
    expect(displayedHundredths(null)).toBeNull();
    const marks = rowMarks([0.00601, 0.0032, 0.00604, -0.01].map(displayedHundredths));
    expect([...marks.best]).toEqual([0, 2]);
    expect([...marks.worst]).toEqual([3]);
  });
});

describe("ranked rows", () => {
  it("ranks only rows that measure one period of the same length", () => {
    expect(RANKED_ROWS.map((row) => row.percent)).toEqual(["monthlyGainPercent", "yearOverYearPercent"]);
    expect(RANKED_ROWS.map((row) => row.amount)).toEqual(["monthlyGain", "yearOverYearGain"]);
  });

  it("marks amounts and percentages independently, so they may name different months", () => {
    // A small portfolio's strong month against a large portfolio's mild one.
    const amounts = rowMarks(rankedFigures([5000, 20000, -3000, 9000], "amount", false));
    const percents = rowMarks(rankedFigures([0.05, 0.02, -0.01, 0.03], "percent", false));
    expect([...amounts.best]).toEqual([1]);
    expect([...percents.best]).toEqual([0]);
  });

  it("leaves the month in progress out of both comparisons", () => {
    const percents = rowMarks(rankedFigures([0.01, -0.02, 0.005, 0.09], "percent", true));
    const amounts = rowMarks(rankedFigures([100, -200, 50, 900], "amount", true));
    expect(percents.best.has(3) || percents.worst.has(3)).toBe(false);
    expect(amounts.best.has(3) || amounts.worst.has(3)).toBe(false);
    expect([...percents.best]).toEqual([0]);
  });

  it("keeps the latest month once it is closed", () => {
    expect([...rowMarks(rankedFigures([0.01, -0.02, 0.005, 0.09], "percent", false)).best]).toEqual([3]);
  });

  it("never marks a month without a comparison, such as the first statement", () => {
    const marks = rowMarks(rankedFigures([null, 0.01, -0.03, 0.02], "percent", false));
    expect(marks.best.has(0) || marks.worst.has(0)).toBe(false);
  });

  it("ranks percentages as displayed and amounts to the cent", () => {
    expect(rankedFigures([0.00601, 0.00604], "percent", false)).toEqual([60, 60]);
    expect(rankedFigures([1234, Number.NaN, null], "amount", false)).toEqual([1234, null, null]);
  });
});
