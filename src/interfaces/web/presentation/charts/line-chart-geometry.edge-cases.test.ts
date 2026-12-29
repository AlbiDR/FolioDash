import { describe, expect, it } from "vitest";
import { computeLineChart, type ChartSeries } from "./line-chart-geometry";

const LAYOUT = { width: 720, height: 300, margin: { top: 12, right: 78, bottom: 28, left: 8 }, includeZero: false };
const WEEK = 7 * 86_400_000;

const line = (id: string, values: readonly (number | null)[]): ChartSeries => ({
  id,
  label: id,
  points: values.map((value, index) => ({ time: Date.UTC(2026, 0, 1) + index * WEEK, value })),
});

describe("chart geometry", () => {
  it("is empty when no point has a value, however many series and points there are", () => {
    const chart = computeLineChart([line("a", [null, null]), line("b", [])], LAYOUT);
    expect(chart.empty).toBe(true);
    expect(chart.series).toEqual([]);
    expect(chart.xTicks).toEqual([]);
  });

  it("leaves out a point that has no value instead of drawing it as zero", () => {
    const chart = computeLineChart([line("a", [100, null, 200])], LAYOUT);
    expect(chart.empty).toBe(false);
    expect(chart.series[0]?.points.map((point) => point.value)).toEqual([100, 200]);
  });

  it("writes straight and stepped lines as plain path commands, one corner to a statement", () => {
    const wide = { ...LAYOUT, width: 186, height: 140, margin: { top: 0, right: 78, bottom: 40, left: 8 } };
    const chart = computeLineChart([line("a", [0, 10, 5]), { ...line("b", [0, 10, 5]), dashed: true }], wide);
    expect(chart.series[0]?.paths).toEqual(["M8,100L58,9.09L108,54.55"]);
    expect(chart.series[1]?.paths).toEqual(["M8,100L58,100L58,9.09L108,9.09L108,54.55"]);
  });

  it("puts a flat series in the middle of the plot, with room above and below, not on an edge", () => {
    const chart = computeLineChart([line("a", [100, 100, 100])], LAYOUT);
    const middle = chart.plot.top + chart.plot.height / 2;
    for (const point of chart.series[0]?.points ?? []) {
      expect(point.y).toBeGreaterThan(chart.plot.top);
      expect(point.y).toBeLessThan(chart.plot.top + chart.plot.height);
      expect(Math.abs(point.y - middle)).toBeLessThan(1);
    }
    expect(chart.yTicks.length).toBeGreaterThan(0);
  });

  it("gives a series that is flat at zero a span of one unit either side", () => {
    const chart = computeLineChart([line("a", [0, 0])], LAYOUT);
    const middle = chart.plot.top + chart.plot.height / 2;
    expect(chart.series[0]?.points.every((point) => Math.abs(point.y - middle) < 1)).toBe(true);
  });

  it("brings zero into view when the layout asks for it", () => {
    const chart = computeLineChart([line("a", [100, 200])], { ...LAYOUT, includeZero: true });
    expect(chart.yTicks.some((tick) => tick.value === 0)).toBe(true);
  });

  it("starts a zero-floor axis at zero and draws a value below zero on the baseline, keeping its figure", () => {
    const chart = computeLineChart([line("a", [500, 800]), line("b", [-300, 400])], { ...LAYOUT, zeroFloor: true });
    const baseline = chart.plot.top + chart.plot.height;
    expect(chart.domain?.value[0]).toBe(0);
    expect(chart.yTicks.every((tick) => tick.value >= 0)).toBe(true);
    const below = chart.series[1]?.points[0];
    expect(below?.value).toBe(-300);
    expect(below?.y).toBe(Math.round(baseline * 100) / 100);
  });

  it("starts a zero-floor axis at zero even when every value is far above it", () => {
    const chart = computeLineChart([line("a", [9000, 9500])], { ...LAYOUT, zeroFloor: true });
    expect(chart.domain?.value[0]).toBe(0);
  });

  it("fits the axis to the named lines alone, lowest to highest, and keeps the others in place on it", () => {
    const lines = [line("small", [400, 500]), line("beside", [450, 900]), line("large", [9000, 9500])];
    const whole = computeLineChart(lines, { ...LAYOUT, zeroFloor: true });
    const fitted = computeLineChart(lines, { ...LAYOUT, zeroFloor: true, fit: new Set(["small", "beside"]) });
    const own = computeLineChart(lines.slice(0, 2), { ...LAYOUT, includeZero: false });
    expect(whole.domain?.value[0]).toBe(0);
    expect(fitted.domain).toEqual(own.domain);
    expect(fitted.series.slice(0, 2)).toEqual(own.series);
    // The large line is exactly where the scale puts it, above the plot, never squeezed into it.
    expect(fitted.series[2]?.points[0]?.y).toBeLessThan(fitted.plot.top);
    expect(fitted.xTicks).toEqual(whole.xTicks);
  });
});
