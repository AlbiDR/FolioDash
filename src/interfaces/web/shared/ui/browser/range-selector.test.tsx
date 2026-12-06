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

/** Resolves after two frames, once observers have measured and the rerender has been painted. */
const frames = (): Promise<void> =>
  new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resolve();
      });
    });
  });

function indicatorOn(label: string): boolean {
  const indicator = host.querySelector<HTMLElement>(".segment-indicator");
  const chosen = [...host.querySelectorAll("button")].find((button) => button.textContent === label);
  if (indicator === null || chosen === undefined || indicator.hidden) return false;
  return (
    indicator.style.getPropertyValue("--indicator-left") === `${String(chosen.offsetLeft)}px` &&
    indicator.style.getPropertyValue("--indicator-width") === `${String(chosen.offsetWidth)}px`
  );
}

it("measures one surface onto the chosen segment and follows a new choice", async () => {
  const labels = [
    { id: "short", label: "1M" },
    { id: "long", label: "Since the first statement" },
  ];
  render(<RangeSelector label="Range" options={labels} value="short" onChange={vi.fn()} />, host);
  await frames();
  expect(indicatorOn("1M")).toBe(true);
  expect(host.querySelector(".segment-indicator")?.getAttribute("aria-hidden")).toBe("true");
  render(<RangeSelector label="Range" options={labels} value="long" onChange={vi.fn()} />, host);
  await frames();
  expect(indicatorOn("Since the first statement")).toBe(true);
});
