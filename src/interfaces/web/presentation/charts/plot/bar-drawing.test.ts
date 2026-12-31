import { describe, expect, it } from "vitest";
import type { ChartView } from "../motion/chart-view";
import { type BarMonth, type BarScene, barPath, dividerAt, firstPlace } from "./bar-drawing";
import { barDrawing } from "./bar-scene-drawing";

/** `count` months from `first` on, over 200 units, with the zero line in the middle of the plot. */
const view = (first: number, count: number): ChartView => ({
  time: [first, first + count],
  value: [-100, 100],
  plot: { left: 0, top: 10, width: 200, height: 100 },
});
const month = (place: number, value: number | null = 100): BarMonth => ({
  key: `m${String(place)}`,
  place,
  value,
  state: "bars-item",
  tone: "bar gain",
});
const scene = (first: number, count: number, more: Partial<BarScene> = {}): BarScene => ({
  months: Array.from({ length: count }, (_, index) => month(first + index)),
  pending: null,
  gap: 0,
  history: 1,
  ...more,
});
/** The left edge, the tip and the right edge of a bar, read from its outline. */
function edges(path: string) {
  const numbers = (path.match(/-?[\d.]+/g) ?? []).map(Number);
  const across = numbers.filter((_, index) => index % 2 === 0);
  const down = numbers.filter((_, index) => index % 2 === 1);
  return { left: Math.min(...across), right: Math.max(...across), top: Math.min(...down), foot: Math.max(...down) };
}

describe("firstPlace", () => {
  it("counts a month in the same place in every period that has it", () => {
    const before = new Map([
      ["a", 0],
      ["b", 1],
      ["c", 2],
    ]);
    expect(firstPlace(before, ["b", "c"])).toBe(1);
    expect(firstPlace(before, ["y", "z", "a", "b", "c"])).toBe(-2);
    expect(firstPlace(before, ["x"])).toBeNull();
  });
});

describe("barPath", () => {
  it("draws a month in its band, with its tip on its value and its foot clear of the zero line", () => {
    // Bands of 20: a bar of 12.4 in the middle of the third one.
    const { left, right, top, foot } = edges(barPath(view(0, 10), scene(0, 10), month(2)));
    expect([left, right]).toEqual([43.8, 56.2]);
    expect([top, foot]).toEqual([10, 58]);
  });

  it("stands the month in progress its gap away, with the divider in the middle of it", () => {
    const pending = scene(0, 10, { pending: 9, gap: 10 });
    expect(edges(barPath(view(0, 10), pending, month(9))).left).toBeCloseTo(180 + 10 + 3.8, 3);
    expect(edges(barPath(view(0, 10), pending, month(8))).left).toBeCloseTo(160 + 3.8, 3);
    expect(dividerAt(view(0, 10), pending)).toBeCloseTo(185, 6);
  });
});

describe("barDrawing", () => {
  it("tells what moves from what stays and from what cannot be compared", () => {
    expect(barDrawing.compare(scene(0, 10), scene(0, 10))).toBe("same");
    expect(barDrawing.compare(scene(0, 10), scene(4, 6))).toBe("moves");
    expect(barDrawing.compare(scene(0, 10), scene(0, 10, { months: [month(0, 5)] }))).toBe("moves");
    expect(barDrawing.compare(scene(0, 10), scene(0, 10, { history: 2 }))).toBe("apart");
  });

  it("keeps the months that leave until the change is over, each once", () => {
    const midway = barDrawing.mix(scene(0, 10), scene(4, 6), 0.5);
    expect(midway.months.map(({ place }) => place).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(barDrawing.mix(midway, scene(0, 10), 0.5).months).toHaveLength(10);
  });

  it("names a label by the middle of its month, also when only the period before has it", () => {
    const dates = barDrawing.dates?.(scene(0, 10), scene(4, 6, { pending: 9, gap: 10 }));
    expect(dates?.names("m2")).toBe(2.5);
    expect(dates?.names("m9")).toBe(9.5);
    expect(dates?.room).toBe(10);
  });
});
