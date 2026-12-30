import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createTrackSlide, nearestOption } from "./track-slide";

// Three options of different widths, as a chart's periods are when they are written out.
const OPTIONS = [
  { left: 0, right: 50 },
  { left: 50, right: 150 },
  { left: 150, right: 190 },
];
const options = () => OPTIONS;
const begin = (x: number) => {
  const aim = vi.fn();
  const choose = vi.fn();
  const slide = createTrackSlide({ aim, choose });
  slide.press(x);
  return { aim, choose, slide };
};

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("finds the option under the finger by its own edges, and the closest one beyond the ends", () => {
  expect([-30, 20, 60, 145, 160, 900].map((x) => nearestOption(OPTIONS, x))).toEqual([0, 0, 1, 1, 2, 2]);
});

it("leaves a press that hardly moves to the button's own tap", () => {
  const { aim, choose, slide } = begin(20);
  expect(slide.move(25, options)).toBe(false);
  slide.end(true);
  expect(aim).not.toHaveBeenCalled();
  expect(choose).not.toHaveBeenCalled();
});

it("chooses where the finger lets go and none it passed", () => {
  const { aim, choose, slide } = begin(20);
  expect(slide.move(60, options)).toBe(true);
  expect(slide.move(170, options)).toBe(false);
  slide.end(true);
  expect(aim.mock.calls).toEqual([[1], [2], [null]]);
  expect(choose.mock.calls).toEqual([[2]]);
  vi.runAllTimers();
  expect(choose).toHaveBeenCalledTimes(1);
});

it("chooses an option the finger rests on before it lets go", () => {
  const { choose, slide } = begin(20);
  slide.move(60, options);
  vi.advanceTimersByTime(219);
  expect(choose).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(choose.mock.calls).toEqual([[1]]);
});

it("chooses nothing when the browser takes the press over, and ignores moves after it", () => {
  const { aim, choose, slide } = begin(20);
  slide.move(60, options);
  slide.end(false);
  slide.move(170, options);
  vi.runAllTimers();
  expect(aim.mock.calls).toEqual([[1], [null]]);
  expect(choose).not.toHaveBeenCalled();
});
