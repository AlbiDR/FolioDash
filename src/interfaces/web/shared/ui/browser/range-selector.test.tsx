import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { RangeSelector } from "../range-selector";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const options = [
  { id: "a", label: "A" },
  { id: "b", label: "B" },
  { id: "c", label: "C" },
];

function press(init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  host.querySelector("button")?.dispatchEvent(event);
  return event;
}

it("moves with the arrow keys but leaves browser shortcuts such as Alt+Left alone", () => {
  const onChange = vi.fn();
  render(<RangeSelector label="Range" options={options} value="b" onChange={onChange} />, host);
  const plain = press({ key: "ArrowLeft" });
  expect(plain.defaultPrevented).toBe(true);
  expect(onChange).toHaveBeenCalledTimes(1);
  for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"] as const) {
    const event = press({ key: "ArrowLeft", [modifier]: true });
    expect(event.defaultPrevented).toBe(false);
  }
  expect(onChange).toHaveBeenCalledTimes(1);
});

it("shows a full word, or its letter where the place asks for the shortest, and is always named in full", () => {
  const steps = [
    { id: "d", label: ["Day", "D"] as const },
    { id: "w", label: ["Week", "W"] as const },
  ];
  render(<RangeSelector label="One point per" size="step" options={steps} value="w" onChange={vi.fn()} />, host);
  const buttons = [...host.querySelectorAll("button")];
  const names = (): (string | null)[] =>
    buttons.map((button) => button.querySelector(".choice-word")?.textContent ?? null);
  const widths = (): number[] =>
    buttons.map((button) => button.querySelector(".length-stages")?.getBoundingClientRect().width ?? 0);
  expect(names()).toEqual(["Day", "Week"]);
  const full = widths();
  (host.querySelector(".range-selector") as HTMLElement).style.setProperty("--length-stage", "shortest");
  expect(names()).toEqual(["Day", "Week"]);
  for (const [index, width] of widths().entries()) expect(width).toBeLessThan(full[index] ?? 0);
  expect(buttons.map((button) => button.tabIndex)).toEqual([-1, 0]);
});
