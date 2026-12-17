import { describe, expect, it } from "vitest";
import { type ChartLayout, type ChartSeries, computeLineChart, roundedAxis } from "./line-chart-geometry";

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2026, 0, 1);

const layout: ChartLayout = {
  width: 400,
  height: 200,
  margin: { top: 10, right: 10, bottom: 20, left: 40 },
  includeZero: true,
};

function series(id: string, values: readonly (number | null)[], days: readonly number[]): ChartSeries {
  return { id, label: id, points: values.map((value, index) => ({ time: START + (days[index] ?? 0) * DAY, value })) };
}

describe("computeLineChart", () => {
  it("spaces points by elapsed time, not by position", () => {
    const geometry = computeLineChart([series("a", [1, 2, 3], [0, 1, 31])], layout);
    const [first, second, third] = geometry.series[0]?.points ?? [];
    expect(first && second && third).toBeTruthy();
    const gapOne = (second?.x ?? 0) - (first?.x ?? 0);
    const gapThirty = (third?.x ?? 0) - (second?.x ?? 0);
    expect(gapThirty / gapOne).toBeCloseTo(30, 0);
  });

  it("breaks the line at a missing observation and keeps zero as a real value", () => {
    const geometry = computeLineChart([series("a", [5, 0, null, 7, 8], [0, 1, 2, 3, 4])], layout);
    const only = geometry.series[0];
    expect(only?.paths).toHaveLength(2);
    expect(only?.points).toHaveLength(4);
    const zero = only?.points.find((point) => point.value === 0);
    expect(zero).toBeDefined();
  });

  it("draws no line for a lone point but still plots it", () => {
    const geometry = computeLineChart([series("a", [4], [0])], layout);
    expect(geometry.series[0]?.paths).toEqual([]);
    expect(geometry.series[0]?.points).toHaveLength(1);
    expect(geometry.empty).toBe(false);
  });

  it("maps higher values higher on the screen", () => {
    const geometry = computeLineChart([series("a", [1, 9], [0, 1])], layout);
    const [low, high] = geometry.series[0]?.points ?? [];
    expect((high?.y ?? 0) < (low?.y ?? 0)).toBe(true);
  });

  it("extends the value axis to zero only when asked", () => {
    const data = [series("a", [100, 120], [0, 1])];
    const withZero = computeLineChart(data, layout);
    const withoutZero = computeLineChart(data, { ...layout, includeZero: false });
    expect(Math.min(...withZero.yTicks.map((tick) => tick.value))).toBe(0);
    expect(Math.min(...withoutZero.yTicks.map((tick) => tick.value))).toBeGreaterThan(0);
  });

  it("lets every series inform the shared bounds", () => {
    const geometry = computeLineChart([series("small", [1, 2], [0, 1]), series("large", [900, 1000], [0, 1])], layout);
    const top = Math.max(...geometry.yTicks.map((tick) => tick.value));
    expect(top).toBeGreaterThanOrEqual(1000);
    const small = geometry.series[0]?.points[0];
    const large = geometry.series[1]?.points[0];
    expect((large?.y ?? 0) < (small?.y ?? 0)).toBe(true);
  });

  it("reports an empty chart when nothing was observed", () => {
    expect(computeLineChart([], layout).empty).toBe(true);
    expect(computeLineChart([series("a", [null, null], [0, 1])], layout).empty).toBe(true);
  });

  it("handles any number of series and a flat series", () => {
    const many = Array.from({ length: 12 }, (_, index) => series(`s${String(index)}`, [index, index + 1], [0, 1]));
    expect(computeLineChart(many, layout).series).toHaveLength(12);
    const flat = computeLineChart([series("a", [5, 5], [0, 1])], layout);
    expect(flat.yTicks.length).toBeGreaterThan(1);
  });

  it("is deterministic", () => {
    const data = [series("a", [1, 4, 2], [0, 10, 20])];
    expect(computeLineChart(data, layout)).toEqual(computeLineChart(data, layout));
  });

  it("keeps one month scale at every width while preserving every observation and value bound", () => {
    const data = [series("fund", [100, 105, 102, 110], [0, 31, 62, 365])];
    const phone = computeLineChart(data, { ...layout, width: 260, includeZero: false });
    const desktop = computeLineChart(data, { ...layout, width: 900, includeZero: false });
    // Which labels fit is decided where they are drawn (axis-labels.ts); the ticks themselves are the same months.
    expect(phone.xTicks.map((tick) => tick.time)).toEqual(desktop.xTicks.map((tick) => tick.time));
    expect(phone.series[0]?.points.map((point) => [point.time, point.value])).toEqual(
      desktop.series[0]?.points.map((point) => [point.time, point.value]),
    );
    expect(phone.yTicks.map((tick) => tick.value)).toEqual(desktop.yTicks.map((tick) => tick.value));
    for (const point of phone.series[0]?.points ?? []) {
      expect(point.x).toBeGreaterThanOrEqual(phone.plot.left);
      expect(point.x).toBeLessThanOrEqual(phone.plot.left + phone.plot.width);
    }
  });

  it("marks the first of January, April, July and October over a history of more than eight months", () => {
    const months = (from: number, count: number) =>
      Array.from({ length: count }, (_, index) => Date.UTC(2025, from + index, 15));
    const year = computeLineChart(
      [series("a", [1, 2, 3], [0, 0, 0])].map((entry) => entry),
      layout,
    );
    expect(year.xTicks.length).toBeGreaterThan(0);
    const times = months(6, 17);
    const long = computeLineChart(
      [{ id: "a", label: "a", points: times.map((time, index) => ({ time, value: index })) }],
      layout,
    );
    expect(long.xTicks.map((tick) => new Date(tick.time).toISOString().slice(0, 10))).toEqual([
      "2025-10-01",
      "2026-01-01",
      "2026-04-01",
      "2026-07-01",
      "2026-10-01",
    ]);
    const short = computeLineChart(
      [{ id: "a", label: "a", points: months(0, 4).map((time, index) => ({ time, value: index })) }],
      layout,
    );
    expect(short.xTicks.map((tick) => new Date(tick.time).getUTCMonth())).toEqual([1, 2, 3]);
  });

  describe("rounded value axis", () => {
    const fitted: ChartLayout = { ...layout, includeZero: false };
    const data = [
      series("a", [50_000, 52_000, 56_100], [0, 31, 62]),
      series("b", [43_000, 43_500, 50_500], [0, 31, 62]),
    ];

    it("labels round, evenly spaced steps, not the lowest or highest plotted value", () => {
      const geometry = computeLineChart(data, fitted);
      const values = geometry.yTicks.map((tick) => tick.value);
      const step = (values[1] ?? 0) - (values[0] ?? 0);
      expect([1_000, 2_000, 5_000, 10_000]).toContain(step);
      values.forEach((value, index) => {
        expect(value % step).toBe(0);
        if (index > 0) expect(value - (values[index - 1] ?? 0)).toBe(step);
      });
      expect(values).not.toContain(43_000);
      expect(values).not.toContain(56_100);
    });

    it("spans a rounded range around the data, not from zero, by at most one step on each side", () => {
      const geometry = computeLineChart(data, fitted);
      const [low, high] = geometry.domain?.value ?? [0, 0];
      const values = geometry.yTicks.map((tick) => tick.value);
      const step = (values[1] ?? 0) - (values[0] ?? 0);
      expect([low, high]).toEqual([values[0], values[values.length - 1]]);
      expect(low).toBeGreaterThan(0);
      expect(43_000 - low).toBeLessThanOrEqual(step);
      expect(high - 56_100).toBeLessThanOrEqual(step);
      const ys = geometry.series.flatMap((entry) => entry.points.map((point) => point.y));
      expect(Math.min(...ys)).toBeGreaterThan(geometry.plot.top);
      expect(Math.max(...ys)).toBeLessThan(geometry.plot.top + geometry.plot.height);
    });

    it("never draws a negative step for values that are never negative", () => {
      const geometry = computeLineChart([series("closing", [17_000, 9_000, 120], [0, 31, 62])], fitted);
      expect(geometry.domain?.value[0]).toBe(0);
      expect(Math.min(...geometry.yTicks.map((tick) => tick.value))).toBe(0);
    });

    it("keeps tick labels apart", () => {
      const geometry = computeLineChart(data, fitted);
      const ys = geometry.yTicks.map((tick) => tick.y).sort((left, right) => left - right);
      for (let index = 1; index < ys.length; index++) {
        expect((ys[index] ?? 0) - (ys[index - 1] ?? 0)).toBeGreaterThan(geometry.plot.height * 0.1);
      }
    });
  });

  describe("companion series", () => {
    it("carries a palette slot and a muted flag through, so a companion line can share its fund's colour", () => {
      const data: ChartSeries[] = [
        { ...series("invested", [1, 2], [0, 1]), slot: 3, muted: true },
        { ...series("value", [2, 3], [0, 1]), slot: 3 },
        series("plain", [1, 1], [0, 1]),
      ];
      const plotted = computeLineChart(data, { ...layout, includeZero: false }).series;
      expect(plotted.map((entry) => [entry.slot, entry.muted])).toEqual([
        [3, true],
        [3, false],
        [null, false],
      ]);
    });

    it("lets a companion series inform the axis, so no line is ever drawn outside the plot", () => {
      const data: ChartSeries[] = [
        { ...series("invested", [100, 200], [0, 1]), muted: true },
        series("value", [10, 20], [0, 1]),
      ];
      const geometry = computeLineChart(data, { ...layout, includeZero: false });
      const ys = geometry.series.flatMap((entry) => entry.points.map((point) => point.y));
      expect(Math.min(...ys)).toBeGreaterThanOrEqual(geometry.plot.top);
      expect(Math.max(...ys)).toBeLessThanOrEqual(geometry.plot.top + geometry.plot.height);
    });
  });
});

// Bounds must not depend on how many arguments the JavaScript engine accepts.
it("lays out 150,000 observations across many series without dropping points or bounds", () => {
  const data: ChartSeries[] = Array.from({ length: 100 }, (_, slot) => ({
    id: String(slot),
    label: String(slot),
    points: Array.from({ length: 1500 }, (_, index) => ({ time: START + index * DAY, value: slot * 1500 + index })),
  }));
  const geometry = computeLineChart(data, layout);
  expect(geometry.series).toHaveLength(100);
  expect(geometry.series.reduce((count, entry) => count + entry.points.length, 0)).toBe(150_000);
  expect(Math.min(...geometry.yTicks.map((tick) => tick.value))).toBe(0);
  expect(geometry.domain?.value[1]).toBeGreaterThanOrEqual(149_999);
  expect(Math.max(...geometry.yTicks.map((tick) => tick.value)) % 10_000).toBe(0);
  expect(geometry.series[99]?.points[1499]?.value).toBe(149_999);
});

describe("recorded lines", () => {
  const spiky = [10, 12, 30, 5, 6, 40, 38, 8];
  const days = [0, 30, 61, 91, 122, 152, 183, 213];

  it("join a value line with straight segments through each recorded point by default", () => {
    const geometry = computeLineChart([series("value", spiky, days)], layout);
    const [entry] = geometry.series;
    expect(entry?.paths[0]).not.toMatch(/C/);
    for (const point of entry?.points ?? []) expect(entry?.paths[0]).toContain(`${String(point.x)},${String(point.y)}`);
  });

  it("draw a value line as the monotone curve through every statement where the chart asks for it", () => {
    const geometry = computeLineChart([series("value", spiky, days)], { ...layout, rounded: true });
    const [entry] = geometry.series;
    const path = entry?.paths[0] ?? "";
    expect(path.startsWith("M")).toBe(true);
    for (const point of entry?.points ?? []) expect(path).toContain(`${String(point.x)},${String(point.y)}`);
    // Every control point stays between the two statements its segment joins, so the curve never overshoots them.
    const numbers = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    const points = entry?.points ?? [];
    expect(numbers.length).toBe(2 + (points.length - 1) * 6);
    for (let segment = 0; segment < points.length - 1; segment++) {
      const from = points[segment];
      const to = points[segment + 1];
      if (from === undefined || to === undefined) continue;
      const low = Math.min(from.y, to.y) - 0.01;
      const high = Math.max(from.y, to.y) + 0.01;
      for (const control of [3, 5]) {
        const y = numbers[2 + segment * 6 + control] ?? NaN;
        expect(y).toBeGreaterThanOrEqual(low);
        expect(y).toBeLessThanOrEqual(high);
      }
    }
  });

  it("draw net invested, dashed or quiet, in steps that hold each value until the next statement", () => {
    for (const rounded of [false, true]) {
      const geometry = computeLineChart(
        [
          { ...series("invested", spiky, days), dashed: true },
          { ...series("companion", spiky, days), muted: true },
        ],
        { ...layout, rounded },
      );
      for (const entry of geometry.series) {
        const path = entry.paths[0] ?? "";
        expect(path).not.toMatch(/C/);
        entry.points.forEach((point, index) => {
          expect(path).toContain(`${String(point.x)},${String(point.y)}`);
          const before = entry.points[index - 1];
          if (before !== undefined) expect(path).toContain(`${String(point.x)},${String(before.y)}`);
        });
      }
    }
  });

  it("joins two observations on one spot straight even where the curve is asked for", () => {
    const geometry = computeLineChart([series("value", [10, 12, 14], [0, 0, 30])], { ...layout, rounded: true });
    expect(geometry.series[0]?.paths[0]).not.toMatch(/C/);
  });

  it("still breaks the line at a missing observation", () => {
    const geometry = computeLineChart([series("value", [10, 20, null, 15, 25], [0, 1, 2, 3, 4])], layout);
    expect(geometry.series[0]?.paths).toHaveLength(2);
  });
});

describe("roundedAxis", () => {
  it("keeps one tick step however the range falls, so a slightly higher peak does not loosen the chart", () => {
    // The same history with its highest point at 55.3k and at 56.1k used to give 42k to 56k in steps of 2k, then 40k to 60k in steps of 5k.
    const [lowTight, highTight, ticksTight] = roundedAxis(42.5, 55.7);
    expect([lowTight, highTight]).toEqual([42, 56]);
    expect(ticksTight).toEqual([42, 44, 46, 48, 50, 52, 54, 56]);
    const [lowLoose, highLoose, ticksLoose] = roundedAxis(42.5, 56.5);
    expect([lowLoose, highLoose]).toEqual([42, 58]);
    expect(ticksLoose.slice(0, 2)).toEqual([42, 44]);
  });

  it("reaches at most one step beyond the range, with ticks on every step", () => {
    for (const [low, high] of [
      [0, 1],
      [0, 37],
      [120.5, 124.5],
      [-5, 5],
      [-300, -20],
      [1000, 1_000_000],
      [0.001, 0.0043],
    ] as const) {
      const [start, end, ticks] = roundedAxis(low, high);
      const step = (ticks[1] ?? 0) - (ticks[0] ?? 0);
      expect(start).toBeLessThanOrEqual(low + 1e-9);
      expect(end).toBeGreaterThanOrEqual(high - 1e-9);
      expect(low - start).toBeLessThan(step + 1e-9);
      expect(end - high).toBeLessThan(step + 1e-9);
      expect(ticks[0]).toBe(start);
      expect(ticks.at(-1)).toBe(end);
      expect(ticks.length).toBeLessThanOrEqual(12);
    }
  });

  it("keeps a zero end at zero", () => {
    const [start, end] = roundedAxis(0, 4_321);
    expect(start).toBe(0);
    expect(end).toBeGreaterThanOrEqual(4_321);
  });
});
