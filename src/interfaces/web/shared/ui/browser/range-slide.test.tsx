import { render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import "../../tokens.css";
import "../../../app/styles/controls-and-charts.css";
import { RangeSelector } from "../range-selector";

const host = document.createElement("div");
document.body.append(host);
const options = ["1W", "2W", "1M", "3M", "All"].map((id) => ({ id, label: id }));
const onChange = vi.fn();
const track = (): HTMLElement => host.querySelector(".range-selector") as HTMLElement;
const middle = (place: number): { clientX: number; clientY: number } => {
  const box = (track().querySelectorAll("button")[place] as HTMLElement).getBoundingClientRect();
  return { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
};
const point = (type: string, place: number): void => {
  track().dispatchEvent(
    new PointerEvent(type, { bubbles: true, isPrimary: true, button: 0, pointerId: 1, ...middle(place) }),
  );
};

beforeEach(() => {
  vi.useFakeTimers();
  onChange.mockClear();
  // A synthetic pointer is not one the browser can capture.
  vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => undefined);
  render(<RangeSelector label="Range" size="range" options={options} value="1W" onChange={onChange} />, host);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  render(null, host);
});

it("chooses the option a slide ends on, and none of those it passed", () => {
  point("pointerdown", 0);
  for (const place of [1, 2, 3]) point("pointermove", place);
  expect(onChange).not.toHaveBeenCalled();
  point("pointerup", 3);
  expect(onChange.mock.calls).toEqual([["3M"]]);
});

it("chooses the option the finger rests on before it lets go", () => {
  point("pointerdown", 0);
  point("pointermove", 2);
  vi.advanceTimersByTime(400);
  expect(onChange.mock.calls).toEqual([["1M"]]);
});

it("chooses nothing when the browser takes the press over, to scroll the page", () => {
  point("pointerdown", 0);
  point("pointermove", 2);
  point("pointercancel", 2);
  vi.advanceTimersByTime(400);
  expect(onChange).not.toHaveBeenCalled();
});

it("leaves a tap to the option's own button", () => {
  point("pointerdown", 2);
  point("pointerup", 2);
  expect(onChange).not.toHaveBeenCalled();
  (track().querySelectorAll("button")[2] as HTMLElement).click();
  expect(onChange.mock.calls).toEqual([["1M"]]);
});
