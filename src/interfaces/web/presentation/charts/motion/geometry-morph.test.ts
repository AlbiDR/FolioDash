import { describe, expect, it } from "vitest";
import {
  type ChartView,
  type MorphTransform,
  cameraViews,
  isIdentity,
  mapAlong,
  zoomTime,
  mapTo,
  viewAlong,
  viewAt,
  viewFrom,
  viewOf,
} from "./geometry-morph";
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

/** Where a time and value are drawn on a chart, written here from the axes alone so the test does not reuse the code under test. */
function drawnAt(geometry: ChartGeometry, time: number, value: number): { x: number; y: number } {
  const domain = geometry.domain;
  if (domain === null) throw new Error("expected a non-empty chart");
  const { plot } = geometry;
  const x = plot.left + ((time - domain.time[0]) / (domain.time[1] - domain.time[0])) * plot.width;
  const y = plot.top + plot.height - ((value - domain.value[0]) / (domain.value[1] - domain.value[0])) * plot.height;
  return { x, y };
}

function apply(transform: MorphTransform, point: { x: number; y: number }): { x: number; y: number } {
  return {
    x: transform.scaleX * point.x + transform.translateX,
    y: transform.scaleY * point.y + transform.translateY,
  };
}

function extentOf(geometry: ChartGeometry): ChartView {
  const view = viewOf(geometry);
  if (view === null) throw new Error("expected a chart with extent");
  return view;
}

describe("the map between two charts", () => {
  const previous = chart([0, 10, 20, 30, 40], [100, 250, 180, 320, 300]);
  const next = chart([10, 20, 30, 40, 50, 60], [240, 170, 330, 310, 400, 420]);

  it("places every position of the next chart where the previous axes would draw it", () => {
    const transform = mapTo(extentOf(next), extentOf(previous));
    const domain = next.domain;
    if (domain === null) throw new Error("expected a non-empty chart");
    for (let step = 0; step <= 8; step += 1) {
      const time = domain.time[0] + ((domain.time[1] - domain.time[0]) * step) / 8;
      for (let valueStep = 0; valueStep <= 8; valueStep += 1) {
        const value = domain.value[0] + ((domain.value[1] - domain.value[0]) * valueStep) / 8;
        const morphed = apply(transform, drawnAt(next, time, value));
        const expected = drawnAt(previous, time, value);
        expect(morphed.x).toBeCloseTo(expected.x, 6);
        expect(morphed.y).toBeCloseTo(expected.y, 6);
      }
    }
  });

  it("keeps both directions of each axis, so lines do not flip while they move", () => {
    const transform = mapTo(extentOf(next), extentOf(previous));
    expect(transform.scaleX).toBeGreaterThan(0);
    expect(transform.scaleY).toBeGreaterThan(0);
  });

  it("does nothing when the axes already match", () => {
    expect(isIdentity(mapTo(extentOf(next), extentOf(next)))).toBe(true);
  });

  it("has no view of an empty chart, so nothing is mapped", () => {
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

describe("the camera between two periods", () => {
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

  it("maps a drawing exactly onto any view, and back", () => {
    const view = viewAt(short, long, 0.4);
    const map = mapTo(long, view);
    for (const [time, value] of [
      [long.time[0], long.value[0]],
      [(long.time[0] + long.time[1]) / 2, 250],
      [long.time[1], long.value[1]],
    ] as const) {
      const drawn = apply(map, shownAt(long, time, value));
      const expected = shownAt(view, time, value);
      expect(drawn.x).toBeCloseTo(expected.x, 6);
      expect(drawn.y).toBeCloseTo(expected.y, 6);
    }
    const found = viewFrom(long, map, view.plot);
    expect(found.time[0]).toBeCloseTo(view.time[0], 3);
    expect(found.value[1]).toBeCloseTo(view.value[1], 6);
  });

  it("samples a big zoom finely and a pan at its two ends only", () => {
    expect(cameraViews(short, long).length).toBe(24);
    const moved = { ...short, time: [short.time[0] + 5, short.time[1] + 5] as const };
    expect(cameraViews(short, moved).length).toBe(2);
  });

  it("finds where an interrupted camera has got to, between two of its views", () => {
    const views = cameraViews(short, long);
    const now = viewAlong(views, long, 0.5);
    const map = mapAlong(views, long, 0.5);
    if (now === null) throw new Error("expected a view");
    const point = shownAt(long, long.time[0] + (long.time[1] - long.time[0]) * 0.9, 300);
    const drawn = apply(map, point);
    const seen = apply(mapTo(long, now), point);
    expect(seen.x).toBeCloseTo(drawn.x, 6);
    expect(seen.y).toBeCloseTo(drawn.y, 6);
    expect(isIdentity(mapAlong(views, long, 1))).toBe(true);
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
