import { render } from "preact";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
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

it("keeps five answers on one line each on the narrowest phone, under their thumb's own words", async () => {
  vi.useRealTimers();
  await page.viewport(320, 700);
  // As the whole app has it.
  const sizing = document.createElement("style");
  sizing.textContent = "* { box-sizing: border-box }";
  document.head.append(sizing);
  // The room a panel leaves them at that width.
  host.style.width = "288px";
  const answers = ["No", "Bought", "Sold", "Both", "Sold all"].map((id) => ({ id, label: id }));
  render(<RangeSelector label="Trade" options={answers} value="Bought" onChange={onChange} />, host);
  const buttons = [...track().querySelectorAll<HTMLElement>(":scope > button")];
  const over = [...track().querySelectorAll<HTMLElement>(".choice-words > span")];
  expect(track().scrollWidth).toBeLessThanOrEqual(track().clientWidth);
  expect(new Set(buttons.map((button) => button.querySelector(".choice-word")?.getClientRects().length))).toEqual(
    new Set([1]),
  );
  buttons.forEach((button, place) => {
    const words = button.querySelector(".choice-word")?.getBoundingClientRect() ?? new DOMRect();
    expect(words.height, answers[place]?.label).toBeLessThan(24);
    expect(button.getBoundingClientRect().width).toBeGreaterThanOrEqual(48);
    expect(over[place]?.getBoundingClientRect().left).toBeCloseTo(button.getBoundingClientRect().left, 0);
  });
  // Text twice as large has no room for one line each: the words wrap, and the track stays inside the page.
  host.style.setProperty("--text-small", "1.75rem");
  expect(track().getBoundingClientRect().right).toBeLessThanOrEqual(host.getBoundingClientRect().right + 0.5);
  host.removeAttribute("style");
  sizing.remove();
});
