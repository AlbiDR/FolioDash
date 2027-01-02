import { describe, expect, it } from "vitest";
import { demoPortfolio } from "../../../../app/demo/demo-portfolio";
import type { OverviewModel } from "../overview-model";
import { reportRows, reportYears, rowsBySize } from "./report-list";

const MODEL = demoPortfolio("long");
const MONTHS = MODEL.now?.months ?? [];

describe("reportRows", () => {
  it("states the gains of every month as the model has them, and calculates none", () => {
    const rows = reportRows(MODEL);
    expect(rows.map((row) => row.month)).toEqual(MONTHS);
    for (const { month, value, gains } of rows) {
      expect(value).toBe(month.value);
      expect(gains).toEqual({
        month: { cents: month.monthlyGain, ratio: month.monthlyGainPercent },
        yearToDate: { cents: month.yearToDateGain, ratio: month.yearToDatePercent },
        year: { cents: month.yearOverYearGain, ratio: month.yearOverYearPercent },
        total: { cents: month.gain, ratio: month.gainPercent },
      });
    }
  });

  it("marks only the newest month as running, and only while it is", () => {
    const now = MODEL.now;
    if (now === null) throw new Error("The sample portfolio is empty.");
    const running = (inProgress: boolean): OverviewModel => ({
      ...MODEL,
      now: { ...now, headline: { ...now.headline, inProgress } },
    });
    expect(reportRows(running(true)).map((row) => row.open)).toEqual(MONTHS.map((_, at) => at === MONTHS.length - 1));
    expect(reportRows(running(false)).some((row) => row.open)).toBe(false);
  });

  it("lists for one fund the months it was held, with its own value and its two gains", () => {
    for (const { isin } of MODEL.funds) {
      const rows = reportRows(MODEL, isin);
      for (const { month, value, gains } of rows) {
        const own = month.funds.find((fund) => fund.isin === isin);
        expect(own?.status).not.toBe("closed");
        expect(value).toBe(own?.point?.value);
        expect(Object.keys(gains)).toEqual(["month", "total"]);
        expect(gains.month?.cents).toBe(own?.monthlyGain);
      }
    }
    expect(reportRows(MODEL, "XX0000000000")).toEqual([]);
  });

  it("is empty before the first statement", () => {
    expect(reportRows({ now: null })).toEqual([]);
  });
});

describe("rowsBySize", () => {
  it("keeps every month, and puts the newer of two equal ones first", () => {
    const rows = reportRows(MODEL).slice(0, 3);
    const still = rows.map((row) => ({ ...row, month: { ...row.month, funds: [] } }));
    expect(rowsBySize(still, "amount")).toEqual(still.toReversed());
    expect(rowsBySize(reportRows(MODEL), "percentage")).toHaveLength(MONTHS.length);
  });

  it("orders one fund's months by its own gain", () => {
    const isin = MODEL.funds[0]?.isin ?? "";
    const sizes = rowsBySize(reportRows(MODEL, isin), "amount", isin).flatMap(({ gains }) =>
      gains.month?.cents == null ? [] : [Math.abs(gains.month.cents)],
    );
    expect(sizes.length).toBeGreaterThan(2);
    expect(sizes).toEqual(sizes.toSorted((left, right) => right - left));
  });
});

describe("reportYears", () => {
  it("runs newest first and states each year as its last month does", () => {
    const years = reportYears(reportRows(MODEL));
    expect(years.map(({ year }) => year)).toEqual(
      [...new Set(MONTHS.map(({ period }) => period.slice(0, 4)))].toReversed(),
    );
    for (const { year, rows, result, running, since } of years) {
      const own = MONTHS.filter(({ period }) => period.startsWith(year));
      expect(rows.map((row) => row.month)).toEqual(own.toReversed());
      expect(result?.cents ?? null).toBe(own.at(-1)?.yearToDateGain ?? null);
      expect(since).toBe(own[0]?.period.slice(5, 7) === "01" ? null : own[0]);
      if (!running) expect(own.at(-1)?.period.slice(5, 7)).toBe("12");
    }
  });

  it("gives one fund's years no result, because a fund has no year of its own", () => {
    for (const { result } of reportYears(reportRows(MODEL, MODEL.funds[0]?.isin))) expect(result).toBeNull();
  });
});
