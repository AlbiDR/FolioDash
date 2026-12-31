import { describe, expect, it } from "vitest";
import { type ChartView, placedIn, viewAt, viewOf, zoomTime } from "./chart-view";
import { type ChartGeometry, computeLineChart } from "../line-chart-geometry";

const DAY = 86_400_000;
const START = Date.UTC(2025, 0, 1);
const layout = { width: 640, height: 320, margin: { top: 12, right: 24, bottom: 28, left: 44 }, includeZero: false };

function chart(days: readonly number[], values: readonly number[]): ChartGeometry {
  return computeLineChart(
    [
      {
        id: "value",
        label: "Value",
        points: days.map((day, index) => ({ time: START + day * DAY, value: values[index] ?? 0 })),
      },
    ],
    layout,
  );
}

describe("the view of a chart", () => {
  it("has no view of an empty chart, so nothing moves", () => {
    expect(viewOf(chart([], []))).toBeNull();
  });
});

/** Where a view shows a time and value, written from the view alone. */
function shownAt(view: ChartView, time: number, value: number): { x: number; y: number } {
  const { plot } = view;
  return {
    x: plot.left + ((time - view.time[0]) / (view.time[1] - view.time[0])) * plot.width,
    y: plot.top + plot.height - ((value - view.value[0]) / (view.value[1] - view.value[0])) * plot.height,
  };
}

describe("the way between two periods", () => {
  // A month and ten years that end on the same day, as two chart periods do.
  const year = chart([0, 400, 900, 1500, 2400, 3650], [10, 80, 60, 140, 300, 420]);
  const month = chart([3620, 3630, 3640, 3650], [400, 415, 405, 420]);
  const long = viewOf(year);
  const short = viewOf(month);
  if (long === null || short === null) throw new Error("expected two charts with extent");

  it("starts on the first view and ends on the second, exactly", () => {
    expect(viewAt(short, long, 0)).toEqual(short);
    const end = viewAt(short, long, 1);
    expect(end.time[0]).toBeCloseTo(long.time[0], 3);
    expect(end.time[1]).toBeCloseTo(long.time[1], 3);
    expect(end.value[0]).toBeCloseTo(long.value[0], 6);
    expect(end.value[1]).toBeCloseTo(long.value[1], 6);
  });

  it("keeps the shared last day in place and zooms at a steady rate on a log scale", () => {
    const ratio = (long.time[1] - long.time[0]) / (short.time[1] - short.time[0]);
    for (const progress of [0.25, 0.5, 0.75]) {
      const view = viewAt(short, long, progress);
      expect(view.time[1]).toBeCloseTo(short.time[1], 3);
      expect((view.time[1] - view.time[0]) / (short.time[1] - short.time[0])).toBeCloseTo(ratio ** progress, 6);
    }
  });

  it("zooms in as the mirror image of zooming out", () => {
    for (const progress of [0.2, 0.5, 0.8]) {
      const out = viewAt(short, long, progress);
      const back = viewAt(long, short, 1 - progress);
      expect(back.time[0]).toBeCloseTo(out.time[0], 3);
      expect(back.value[0]).toBeCloseTo(out.value[0], 6);
      expect(back.value[1]).toBeCloseTo(out.value[1], 6);
    }
  });

  it("places a time and a value where the two axes of a view have them", () => {
    const view = viewAt(short, long, 0.4);
    const { x, y } = placedIn(view);
    for (const share of [0, 0.3, 1]) {
      const time = view.time[0] + (view.time[1] - view.time[0]) * share;
      const value = view.value[0] + (view.value[1] - view.value[0]) * share;
      const expected = shownAt(view, time, value);
      expect(x(time)).toBeCloseTo(expected.x, 6);
      expect(y(value)).toBeCloseTo(expected.y, 6);
    }
  });
});

describe("zoomTime", () => {
  const plot = { left: 0, top: 0, width: 300, height: 100 };
  const days = (count: number): ChartView => ({ time: [1000 - count, 1000], value: [0, 1], plot });

  it("gives a long jump a little longer, the same both ways, and a short one the usual time", () => {
    expect(zoomTime(days(30), days(91))).toBe(1);
    expect(zoomTime(days(30), days(30))).toBe(1);
    const long = zoomTime(days(30), days(900));
    expect(long).toBeGreaterThan(1.2);
    expect(zoomTime(days(900), days(30))).toBeCloseTo(long, 9);
    expect(zoomTime(days(7), days(5000))).toBe(1.55);
  });
});
