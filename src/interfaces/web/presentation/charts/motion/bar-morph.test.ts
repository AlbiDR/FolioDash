import { afterEach, describe, expect, it, vi } from "vitest";
import { type BarDrawing, barMatrix, createBarMorph, slotShift } from "./bar-morph";
import type { ChartView } from "./geometry-morph";

/** A drawing of `slots` months across 200 units, with its zero line in the middle of the plot. */
const view = (slots: number, top = 100): ChartView => ({
  time: [0, slots],
  value: [-top, top],
  plot: { left: 0, top: 10, width: 200, height: 100 },
});
const drawing = (keys: readonly string[], shown: ChartView | null = view(keys.length)): BarDrawing => ({
  keys,
  values: keys.map(() => 100),
  view: shown,
  pending: -1,
  gap: 0,
});
const numbers = (matrix: string): number[] => (matrix.match(/-?[\d.]+/g) ?? []).map(Number);

describe("slotShift", () => {
  it("tells how far on the months stand that both periods have", () => {
    expect(slotShift(["a", "b", "c", "d"], ["c", "d"])).toBe(-2);
    expect(slotShift(["c", "d"], ["a", "b", "c", "d"])).toBe(2);
    expect(slotShift(["a"], ["b"])).toBeNull();
  });
});

describe("barMatrix", () => {
  it("leaves a bar where its own drawing has it", () => {
    expect(numbers(barMatrix(view(20), view(20), { slot: 3, value: 100, gap: 10 }))).toEqual([1, 0, 0, 1, 0, 0]);
  });

  it("puts a bar where the other drawing has it, with its width, its tip on its value and its foot clear of zero", () => {
    // Bands of 10 and 20 units: bars of 6.2 and 12.4, slot 2 centered on 25 and 50.
    const [scaleX = 0, , , scaleY = 0, translateX = 0, translateY = 0] = numbers(
      barMatrix(view(10), view(20, 200), { slot: 2, value: 100, gap: 0 }),
    );
    expect(scaleX).toBeCloseTo(0.5, 6);
    expect(scaleX * 50 + translateX).toBeCloseTo(25, 5);
    // The foot stays 2 above the zero line, and 100 goes from the top of the plot to halfway up.
    expect(scaleY * 58 + translateY).toBeCloseTo(58, 3);
    expect(scaleY * 10 + translateY).toBeCloseTo(35, 3);
  });

  it("keeps the pending month its gap away in both", () => {
    const [scaleX = 0, , , , translateX = 0] = numbers(barMatrix(view(10), view(20), { slot: 9, value: 100, gap: 10 }));
    expect(scaleX * (190 + 10) + translateX).toBeCloseTo(95 + 10, 5);
  });
});

/** A bar as the controller sees it: a fake Web Animations `animate`. */
function makeElement(name = "") {
  const animations: { cancel: ReturnType<typeof vi.fn>; progress: number }[] = [];
  const element = {
    name,
    animations,
    animate: vi.fn<(frames: Keyframe[], timing: KeyframeAnimationOptions) => object>(() => {
      const animation = {
        cancel: vi.fn(),
        progress: 0,
        finished: new Promise<void>(() => undefined),
        effect: { getComputedTiming: () => ({ progress: animation.progress }) },
      };
      animations.push(animation);
      return animation;
    }),
    cloneNode: () => makeElement(`copy of ${name}`),
  };
  return element;
}
type FakeElement = ReturnType<typeof makeElement>;

function setup({ reduced = false } = {}) {
  vi.stubGlobal("window", { matchMedia: () => ({ matches: reduced }) });
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (name: string) =>
      ({ "--time-arrival": "560ms", "--ease-morph": " cubic-bezier(0.37, 0, 0.63, 1) " })[name] ?? "",
  }));
  let items: FakeElement[] = [];
  const leaving: FakeElement[] = [];
  const layer = {
    querySelectorAll: () => items,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
    cloneNode: () => ({
      setAttribute: vi.fn(),
      remove: () => leaving.splice(0),
      appendChild: (element: FakeElement) => leaving.push(element),
    }),
    parentNode: { insertBefore: vi.fn() },
  };
  const svg = { querySelector: () => null };
  const morph = createBarMorph(
    () =>
      ({ svg, layer, axes: { value: null, time: null }, id: "bars" }) as unknown as ReturnType<
        Parameters<typeof createBarMorph>[0]
      >,
  );
  return {
    leaving,
    /** Renders these months as the period `key`, keeping the elements of the months that stay. */
    show(next: BarDrawing, key: string): FakeElement[] {
      morph.leave(next.keys);
      items = next.keys.map((name) => items.find((item) => item.name === name) ?? makeElement(name));
      morph.settle(next, key, false);
      return items;
    },
  };
}
const firstFrame = (element: FakeElement | undefined, run = 0): number[] =>
  numbers(String(element?.animate.mock.calls[run]?.[0][0]?.["transform"]));
const lastFrame = (element: FakeElement | undefined, run = 0): number[] =>
  numbers(String(element?.animate.mock.calls[run]?.[0].at(-1)?.["transform"]));

const YEARS = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l", "m", "n", "o", "p", "q", "r", "s", "t"];
const MONTHS = YEARS.slice(10);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createBarMorph", () => {
  it("draws the first period at once, without moving anything", () => {
    const chart = setup();
    for (const item of chart.show(drawing(YEARS), "All")) expect(item.animate).not.toHaveBeenCalled();
  });

  it("does not move the bars when the same period re-renders", () => {
    const chart = setup();
    chart.show(drawing(YEARS), "All");
    for (const item of chart.show(drawing(YEARS, view(20, 200)), "All")) expect(item.animate).not.toHaveBeenCalled();
  });

  it("takes every bar from its old place and width to its new one, on the line charts' clock", () => {
    const chart = setup();
    chart.show(drawing(YEARS), "All");
    const items = chart.show(drawing(MONTHS), "1Y");
    // Month k is slot 10 of 20 and slot 0 of 10: from 105, 6.2 wide, to 10, 12.4 wide.
    const [scaleX = 0, , , , translateX = 0] = firstFrame(items[0]);
    expect(scaleX).toBeCloseTo(0.5, 6);
    expect(scaleX * 10 + translateX).toBeCloseTo(105, 5);
    expect(lastFrame(items[0])).toEqual([1, 0, 0, 1, 0, 0]);
    expect(items[0]?.animate.mock.calls[0]?.[1]).toEqual({ duration: 560, easing: "cubic-bezier(0.37, 0, 0.63, 1)" });
  });

  it("keeps a picture of the months that leave, going on past the edge", () => {
    const chart = setup();
    chart.show(drawing(YEARS), "All");
    chart.show(drawing(MONTHS), "1Y");
    expect(chart.leaving.map(({ name }) => name)).toEqual(YEARS.slice(0, 10).map((key) => `copy of ${key}`));
    const [scaleX = 0, , , , translateX = 0] = lastFrame(chart.leaving[9]);
    // The month before the first one, a band of 20 to the left of it.
    expect(scaleX * 95 + translateX).toBeCloseTo(-10, 5);
    expect(firstFrame(chart.leaving[9])).toEqual([1, 0, 0, 1, 0, 0]);
  });

  it("brings a month that appears from where the old period would have it, not from nothing", () => {
    const chart = setup();
    chart.show(drawing(MONTHS), "1Y");
    const items = chart.show(drawing(YEARS), "All");
    const [scaleX = 0, , , , translateX = 0] = firstFrame(items[9]);
    expect(scaleX * 95 + translateX).toBeCloseTo(-10, 5);
  });

  it("starts from the place on screen when the period changes midway, and ends the old movement", () => {
    const chart = setup();
    chart.show(drawing(YEARS), "All");
    const items = chart.show(drawing(MONTHS), "1Y");
    const running = items[0]?.animations[0];
    if (running === undefined) throw new Error("nothing moves");
    running.progress = 0.5;
    const back = chart.show(drawing(YEARS), "All");
    expect(running.cancel).toHaveBeenCalledOnce();
    expect(chart.leaving).toHaveLength(0);
    // Halfway between a band of 10 and one of 20, on a steady zoom: 14.1. The last month still ends the plot.
    const [scaleX = 0, , , , translateX = 0] = firstFrame(back[19], 1);
    expect(scaleX * 195 + translateX).toBeGreaterThan(192);
    expect(scaleX * 195 + translateX).toBeLessThan(195);
    expect(scaleX).toBeGreaterThan(1.3);
    expect(scaleX).toBeLessThan(1.5);
  });

  it("takes the new period at once under reduced motion", () => {
    const chart = setup({ reduced: true });
    chart.show(drawing(YEARS), "All");
    for (const item of chart.show(drawing(MONTHS), "1Y")) expect(item.animate).not.toHaveBeenCalled();
    expect(chart.leaving).toHaveLength(0);
  });

  it("moves nothing it cannot compare: no scale, or no month in both", () => {
    const chart = setup();
    chart.show(drawing(YEARS, null), "All");
    for (const item of chart.show(drawing(MONTHS), "1Y")) expect(item.animate).not.toHaveBeenCalled();
    for (const item of chart.show(drawing(["x", "y"]), "3M")) expect(item.animate).not.toHaveBeenCalled();
  });
});
