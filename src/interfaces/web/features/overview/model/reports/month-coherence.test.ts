import { describe, expect, it } from "vitest";
import { type IsoDate, dayNumber, fromDayNumber, utcMidnight } from "../../../../../../core/values/iso-date";
import { fundEntries, fundEntryTotals } from "../../../../../../core/portfolio/entries/fund-entries";
import { demoLedger, demoPortfolio, demoUnits } from "../../../../app/demo/demo-portfolio";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import { curveValue } from "../../../../presentation/charts/curve/daily-curve";
import { availableRanges, rangeWindow, pricedTo } from "../chart/chart-range";
import { fundPageLines, wholeFundLines } from "../chart/fund-lines";
import { periodGain } from "../chart/period-gain";
import { chartLine, wholeLines } from "../chart/step-points";
import { computeDashboard, portfolioLine } from "../dashboard-data";
import { monthEndValues, monthKind } from "./month-kind";
import type { OverviewModel } from "../overview-model";

/*
 * One month has one result, wherever it is read (owner, 2027-01-01): a gain worked out by hand from a chart's own values
 * is the gain the cards, the bars and the tables show, to the cent.
 */
const inCents = (value: number | null | undefined): number | null => (value == null ? null : Math.round(value * 100));
const VARIANTS = ["typical", "single", "many", "different", "long", "frequent"] as const;

function totalChart(model: OverviewModel, from: IsoDate | null, step: "day" | "month", start = 0) {
  const prices = {
    line: model.marketValue,
    invested: model.totals.at(-1)?.invested ?? null,
    monthEnds: monthEndValues(model),
  };
  const daily = wholeLines(model, [{ id: "value", line: portfolioLine(model, 0), prices }]).get("value")?.daily;
  return {
    daily,
    line: chartLine(model, portfolioLine(model, start), prices, {
      from,
      step,
      curve: daily,
    }),
  };
}

/** The typical demo with a price on every weekday of its last year for all funds but the last, in odd fractions of a cent. */
function priced(): OverviewModel {
  const ledger = demoLedger("typical");
  const units = demoUnits("typical");
  const until = dayNumber(ledger.snapshots.at(-1)?.date as IsoDate) + 20;
  const market = Object.fromEntries(
    ledger.funds.slice(0, -1).map(({ isin }, at) => {
      const days: [IsoDate, number][] = [];
      for (let day = until - 365; day <= until; day++) {
        const on = fromDayNumber(day) as IsoDate;
        if (![0, 6].includes(new Date(utcMidnight(on)).getUTCDay())) days.push([on, 11.10049 + at + Math.sin(day) / 3]);
      }
      return [isin, days];
    }),
  );
  return overviewFromLedger(ledger, "demo", units, market);
}

const MODELS = [
  ...VARIANTS.map((variant) => [variant, () => demoPortfolio(variant)] as const),
  ["priced", priced] as const,
];

describe.each(MODELS)("the months of the %s demo", (name, build) => {
  const model = build();
  const months = model.now?.months ?? [];

  it("stand on statements, published prices and estimates", () => {
    const kinds = new Set(months.map(monthKind));
    expect(kinds).toContain("Estimated");
    if (name === "priced") expect([...kinds].some((kind) => kind.startsWith("Market"))).toBe(true);
  });

  it("end on the value Performance reads that day, by Day and by Month, and gain what lies between, less money paid in", () => {
    expect(months.length).toBeGreaterThan(1);
    const { daily, line } = totalChart(model, null, "month");
    const points = new Map(line.series[0]?.points.map(({ time, value }) => [time, inCents(value)]));
    for (const [index, month] of months.entries()) {
      const time = utcMidnight(month.date);
      expect(points.get(time), month.date).toBe(month.value);
      expect(inCents(daily === undefined ? null : curveValue(daily, time)), month.date).toBe(month.value);
      const before = months[index - 1];
      if (before === undefined) continue;
      const moved = month.invested - before.invested;
      expect(month.monthlyGain, month.date).toBe(
        (points.get(time) ?? 0) - (points.get(utcMidnight(before.date)) ?? 0) - moved,
      );
    }
  });

  it("are each fund's own values on its page and on Value of each fund, and add up to the portfolio", () => {
    const lines = wholeFundLines(model);
    for (const fund of model.funds) {
      const own = fundPageLines(model, fund, null, 0, "month").value.series[0]?.points ?? [];
      const points = new Map(own.map(({ time, value }) => [time, inCents(value)]));
      const last = own.at(-1)?.time ?? 0;
      for (const month of months) {
        // A fund without prices has no line after the last statement; until the next it counts with what it was worth then.
        if (utcMidnight(month.date) > last) continue;
        const row = month.funds.find(({ isin }) => isin === fund.isin);
        if (row?.point == null || row.status === "closed") continue;
        const time = utcMidnight(month.date);
        expect(points.get(time), `${fund.name} ${month.date}`).toBe(row.point.value);
        const line = lines.get(fund.isin);
        expect(inCents(line === undefined ? null : curveValue(line.daily, time))).toBe(row.point.value);
      }
    }
    for (const month of months)
      expect(month.funds.reduce((sum, { point }) => sum + (point?.value ?? 0), 0)).toBe(month.value);
  });

  it("take in the money Activity lists under the same month", () => {
    const entries = fundEntries(demoLedger(name === "priced" ? "typical" : name));
    const added = months.map(({ period }) => fundEntryTotals(entries.filter(({ month }) => month === period)).change);
    expect(added.slice(1)).toEqual(
      months.slice(1).map(({ invested }, index) => invested - (months[index]?.invested ?? 0)),
    );
  });

  it("are changed by their own last statement, and by none where they have none", () => {
    // Only the first statement may close the month before, which has nothing else.
    const own = new Map(model.dates.slice(1).map((date) => [`${date.slice(0, 7)}-01`, date]));
    const [first, ...later] = model.statementMonths;
    expect(first?.period).toBe(months[0]?.period);
    expect(later.map(({ period, date }) => [period, date])).toEqual(
      [...own].filter(([period]) => period !== first?.period),
    );
  });

  it("are the bars of Month on month gain", () => {
    expect(computeDashboard(model, "All").bars.map(({ key, value }) => [key, inCents(value)])).toEqual(
      months.map(({ date, monthlyGain }) => [date, monthlyGain]),
    );
  });

  it("give the Year to date range of the chart the Year to date gain", () => {
    const { now } = model;
    if (now === null) throw new Error("The demo has statements.");
    // Where the history begins within the year, the whole of it is the year, and All is what the chart offers.
    if (!availableRanges(model.dates, pricedTo(model)).some(({ id }) => id === "YTD")) return;
    const window = rangeWindow(model.dates, "YTD", pricedTo(model));
    const { lead } = totalChart(model, window.from, "day", window.start).line;
    const gain = periodGain(
      { ...window, lead },
      {
        dates: model.dates,
        values: model.totals.map(({ value }) => value),
        invested: model.totals.map(({ invested }) => invested),
      },
      now,
    );
    expect(window.from).toBe(`${String(Number(now.date.slice(0, 4)) - 1)}-12-31`);
    expect(gain).toEqual({
      since: now.months.at(-1)?.yearToDateFrom,
      cents: now.months.at(-1)?.yearToDateGain,
    });
  });
});
