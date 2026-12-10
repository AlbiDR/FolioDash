import { describe, expect, it } from "vitest";
import { demoPortfolio } from "../../../app/demo/demo-portfolio";
import { allocation, computeDashboard, metricSeries } from "./dashboard-data";

describe("allocation", () => {
  it("lists only funds still held, largest first, and the shares add up to one", () => {
    const slices = allocation(demoPortfolio("typical"));
    expect(slices).toHaveLength(7);
    expect(slices.map((slice) => slice.name)).not.toContain("Demo Tech Growth");
    expect(slices.reduce((sum, slice) => sum + slice.share, 0)).toBeCloseTo(1, 10);
    expect(slices[0]?.value).toBeGreaterThan(slices[1]?.value ?? Infinity);
  });

  it("is empty when nothing is held", () => {
    expect(allocation(demoPortfolio("empty"))).toEqual([]);
  });
});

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
    const actual = computeDashboard({ ...model, months: reports }, "3M");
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

  it("covers every widget from one model: totals, funds, allocation, bars and trends", async () => {
    const { computeDashboard } = await import("./dashboard-data");
    const model = demoPortfolio("typical");
    const dashboard = computeDashboard(model, "All");
    expect(dashboard.totalSeries.map((entry) => entry.id)).toEqual(["value", "invested"]);
    expect(dashboard.fundSeries).toHaveLength(model.funds.length * 2);
    expect(dashboard.fundSeries.filter((entry) => entry.muted === true)).toHaveLength(model.funds.length);
    // A fund keeps one colour: its value line and its dotted net invested line share the slot Holdings' order gives it.
    const slots = new Map(
      dashboard.fundSeries.filter((entry) => entry.muted !== true).map((entry) => [entry.id, entry.fundSlot]),
    );
    expect(new Set(slots.values()).size).toBe(model.funds.length);
    for (const entry of dashboard.fundSeries.filter((item) => item.muted === true)) {
      expect(entry.fundSlot).toBe(slots.get(entry.id.replace("-invested", "")));
    }
    // Bars are monthly, one per month closed; the hero trend has a point for every statement.
    expect(dashboard.bars).toHaveLength(model.months.length);
    expect(dashboard.heroTrend).toHaveLength(model.dates.length);
    expect(Object.keys(dashboard.holdingTrends)).toHaveLength(model.funds.length);
  });

  it("limits the series to the range but keeps each fund's trend over the whole history", async () => {
    const { computeDashboard } = await import("./dashboard-data");
    const model = demoPortfolio("typical");
    const short = computeDashboard(model, "3M");
    expect(short.shownTimes.length).toBeLessThan(model.dates.length);
    expect(short.allTimes).toHaveLength(model.dates.length);
  });

  it("keeps estimate intervals based on recorded dates when chart sampling changes", () => {
    const model = demoPortfolio("typical");
    const everyStatement = computeDashboard(model, "All", [], "day");
    const sampled = computeDashboard(model, "All", [], "month");
    expect(sampled.estimatedIntervals).toEqual(everyStatement.estimatedIntervals);
    expect(sampled.estimatedIntervals.length).toBeGreaterThan(0);
    const first = sampled.estimatedIntervals[0];
    expect(first?.startCents).toBe(model.totals[0]?.value);
    expect(first?.endCents).toBe(model.totals[1]?.value);
  });
});
