import { describe, expect, it } from "vitest";
import {
  compoundedReturn,
  eur,
  FUND_SERIES,
  fundChanges,
  LAST_MONTH,
  MONTH_COUNT,
  monthGain,
  monthReturn,
  percent,
  PORTFOLIO_INVESTED,
  PORTFOLIO_VALUE,
  round1,
} from "../../../scripts/docs/mockups/portfolio-mockup-data";
import { buildPortfolioMockup } from "../../../scripts/docs/mockups/portfolio-mockup";

const months = Array.from({ length: MONTH_COUNT }, (_, month) => month);

describe("the invented Portfolio history", () => {
  it("adds up: the funds make the portfolio value and net invested in every month", () => {
    for (const month of months) {
      const value = FUND_SERIES.reduce((sum, fund) => sum + (fund.value[month] ?? 0), 0);
      const invested = FUND_SERIES.reduce((sum, fund) => sum + (fund.invested[month] ?? 0), 0);
      expect(PORTFOLIO_VALUE[month]).toBeCloseTo(value, 2);
      expect(PORTFOLIO_INVESTED[month]).toBeCloseTo(invested, 2);
    }
  });

  it("splits each month's change in gain exactly across the funds", () => {
    for (const month of months.slice(1)) {
      const total = fundChanges(month).reduce((sum, row) => sum + row.change, 0);
      expect(total).toBeCloseTo(monthGain(month), 1);
    }
  });

  it("lists the largest move first and takes a return from the previous month's value", () => {
    const rows = fundChanges(LAST_MONTH - 1);
    expect(rows.map((row) => Math.abs(row.change))).toEqual(
      rows.map((row) => Math.abs(row.change)).sort((a, b) => b - a),
    );
    expect(monthReturn(LAST_MONTH)).toBeCloseTo(
      (100 * monthGain(LAST_MONTH)) / (PORTFOLIO_VALUE[LAST_MONTH - 1] ?? 1),
      10,
    );
  });

  it("compounds the returns of the months it is given", () => {
    const a = monthReturn(3);
    const b = monthReturn(4);
    expect(compoundedReturn([3, 4])).toBeCloseTo(100 * ((1 + a / 100) * (1 + b / 100) - 1), 10);
  });

  it("gives every fund a well-formed invented code", () => {
    for (const fund of FUND_SERIES) expect(fund.code).toMatch(/^XSDEMO[A-Z]{2}000\d$/);
  });
});

describe("figures as drawn", () => {
  it("uses dots for thousands, a comma for cents and the sign of a change", () => {
    expect(eur(44752.65)).toBe("44.752,65€");
    expect(eur(-815.44, true)).toBe("-815,44€");
    expect(eur(0.5, true)).toBe("+0,50€");
    expect(percent(-1.8123)).toBe("-1,81%");
    expect(percent(54.44, false)).toBe("54,44%");
  });

  it("rounds an exact tie to the even digit and anything else to the nearest", () => {
    expect(round1(2655.25)).toBe(2655.2);
    expect(round1(2655.75)).toBe(2655.8);
    expect(round1(2655.26)).toBe(2655.3);
    expect(round1(411.24)).toBe(411.2);
  });
});

describe("the mockup picture", () => {
  const picture = buildPortfolioMockup();

  it("is deterministic and has every group opened and closed", () => {
    expect(buildPortfolioMockup()).toBe(picture);
    expect(picture.match(/<g[ >]/g)?.length).toBe(picture.match(/<\/g>/g)?.length);
    expect(picture.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="8480"')).toBe(true);
    expect(picture.endsWith("</svg>")).toBe(true);
  });

  it("shows the figures of the history, not typed copies", () => {
    expect(picture).toContain(eur(PORTFOLIO_VALUE[LAST_MONTH] ?? 0));
    expect(picture).toContain(eur(monthGain(LAST_MONTH), true));
    for (const fund of FUND_SERIES) {
      expect(picture).toContain(fund.nickname);
      expect(picture).toContain(fund.code);
    }
  });

  it("draws November selected, and cuts the picture to a band when asked", () => {
    const november = buildPortfolioMockup({ november: true, crop: { y: 5350, height: 1414 } });
    expect(picture).toContain("Month so far");
    expect(november).toContain("November 2026");
    expect(november).toContain(eur(monthGain(LAST_MONTH - 1), true));
    expect(november).toContain('height="1414" viewBox="100 5350 1080 1414"');
  });

  it("carries no dash that the punctuation policy forbids", () => {
    for (const code of [0x2013, 0x2014]) expect(picture).not.toContain(String.fromCharCode(code));
  });
});
