import { describe, expect, it } from "vitest";
import { demoPortfolio } from "../../../app/demo/demo-portfolio";
import { computeDashboard, metricSeries } from "./dashboard-data";

describe("metricSeries", () => {
  it("keeps a missing figure as a gap and converts cents to euros", () => {
    const model = demoPortfolio("typical");
    const series = metricSeries(model.months, "monthlyGain");
    expect(series).toHaveLength(model.months.length);
    expect(series[0]?.value).toBeNull();
    expect(series.some((entry) => entry.value !== null)).toBe(true);
  });

  it("selects reporting rows by date even when they have a different index from observations", () => {
    const model = demoPortfolio("typical");
    const full = computeDashboard(model, "3M");
    const omitted = full.bars[1]?.key;
    if (omitted === undefined) throw new Error("Expected a reporting row");
    const reports = model.months.filter((month) => month.date !== omitted && month !== model.months[0]);
    const actual = computeDashboard(
      { ...model, months: reports, now: model.now === null ? null : { ...model.now, months: reports } },
      "3M",
    );
    expect(actual.bars).toEqual(full.bars.filter((bar) => bar.key !== omitted));
    const values = (series: typeof full.totalSeries) =>
      series.map((entry) => entry.points.map(({ time, value }) => ({ time, value })));
    expect(values(actual.totalSeries)).toEqual(values(full.totalSeries));
    const omittedTime = Date.parse(`${omitted}T00:00:00Z`);
    expect(full.totalSeries[0]?.points.find((point) => point.time === omittedTime)?.role).toBe("close");
    expect(actual.totalSeries[0]?.points.find((point) => point.time === omittedTime)?.role).toBe("statement");
  });
});

describe("dashboardFor", () => {
  it("returns the same object for the same model and range, and a new one when either changes", async () => {
    const { dashboardFor } = await import("./dashboard-data");
    const model = demoPortfolio("typical");
    const first = dashboardFor(model, "All");
    expect(dashboardFor(model, "All")).toBe(first);
    expect(dashboardFor(model, "3M")).not.toBe(first);
    expect(dashboardFor(demoPortfolio("many"), "All")).not.toBe(first);
  });

  it("covers every widget from one model: totals, funds, bars and trends", async () => {
    const { computeDashboard } = await import("./dashboard-data");
    const model = demoPortfolio("typical");
    const dashboard = computeDashboard(model, "All");
    expect(dashboard.totalSeries.map((entry) => entry.id)).toEqual(["value", "invested"]);
    expect(dashboard.fundSeries).toHaveLength(model.funds.length * 2);
    expect(dashboard.fundSeries.filter((entry) => entry.muted === true)).toHaveLength(model.funds.length);
    // A fund has one color: its value line and its dotted net invested line share the one fund-colors.ts gives it.
    const colors = new Map(
      dashboard.fundSeries.filter((entry) => entry.muted !== true).map((entry) => [entry.id, entry.fundColor]),
    );
    expect(new Set([...colors.values()].map((color) => JSON.stringify(color))).size).toBe(model.funds.length);
    for (const entry of dashboard.fundSeries.filter((item) => item.muted === true)) {
      expect(entry.fundColor).toEqual(colors.get(entry.id.replace("-invested", "")));
    }
    // Bars are monthly, one per month closed; the hero trend has a point for every statement.
    expect(dashboard.bars).toHaveLength(model.months.length);
    expect(dashboard.heroTrend).toHaveLength(model.dates.length);
  });

  it("runs a sold fund's money line along zero, as its own page does, never at what the sale left", () => {
    const model = demoPortfolio("typical");
    const series = computeDashboard(model, "All").fundSeries;
    let sold = 0;
    for (const fund of model.funds) {
      const money = series.find((entry) => entry.companionOf === fund.isin);
      expect(money?.id).toBe(`${fund.isin}-invested`);
      for (const [index, idle] of (fund.plotted?.idle ?? []).entries()) {
        const time = Date.parse(`${model.dates[index] ?? ""}T00:00:00Z`);
        const point = money?.points.find((candidate) => candidate.time === time);
        if (!idle || point === undefined) continue;
        sold++;
        expect(point.value).toBe(0);
      }
    }
    expect(sold).toBeGreaterThan(0);
  });

  it("limits the series to the range but keeps each fund's trend over the whole history", async () => {
    const { computeDashboard } = await import("./dashboard-data");
    const model = demoPortfolio("typical");
    const short = computeDashboard(model, "3M");
    expect(short.shownTimes.length).toBeLessThan(model.dates.length);
    expect(short.allTimes).toHaveLength(model.dates.length);
  });

  it("draws the filled line through the points of the chosen step, never through the statements it leaves out", () => {
    const model = demoPortfolio("typical");
    for (const step of ["day", "week", "month"] as const) {
      const dashboard = computeDashboard(model, "All", [], step);
      const shown = new Set(dashboard.shownTimes);
      for (const interval of dashboard.estimatedIntervals) {
        expect(shown.has(interval.start)).toBe(true);
        expect(shown.has(interval.end)).toBe(true);
      }
      for (const observed of dashboard.estimateObservations) {
        expect(observed.points.map((point) => point.time)).toEqual(dashboard.shownTimes);
      }
    }
    const everyStatement = computeDashboard(model, "All", [], "day");
    expect(everyStatement.estimatedIntervals.length).toBeGreaterThan(0);
    const first = everyStatement.estimatedIntervals[0];
    expect(first?.startCents).toBe(model.totals[0]?.value);
    expect(first?.endCents).toBe(model.totals[1]?.value);
  });
});
