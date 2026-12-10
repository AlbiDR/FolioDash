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

/** Whether the underline is drawn under the chosen tab's label, within half a pixel, on the tab's bottom edge. */
function indicatorOn(label: string): boolean {
  const indicator = host.querySelector<HTMLElement>(".tab-underline");
  const chosen = [...host.querySelectorAll("button")].find((button) => button.textContent === label);
  const text = chosen?.querySelector<HTMLElement>(".range-tab-label");
  if (indicator === null || chosen === undefined || text === null || text === undefined || indicator.hidden)
    return false;
  const group = host.querySelector<HTMLElement>(".range-tabs")?.getBoundingClientRect();
  const drawn = text.getBoundingClientRect();
  const left = Number.parseFloat(indicator.style.getPropertyValue("--indicator-left"));
  const width = Number.parseFloat(indicator.style.getPropertyValue("--indicator-width"));
  return (
    group !== undefined &&
    Math.abs(left - (drawn.left - group.left)) <= 0.5 &&
    Math.abs(width - drawn.width) <= 0.5 &&
    indicator.style.getPropertyValue("--indicator-top") === `${String(chosen.offsetTop + chosen.offsetHeight)}px`
  );
}

it("measures one underline under the chosen tab's label and follows a new choice", async () => {
  const labels = [
    { id: "short", label: "1M" },
    { id: "long", label: "Since the first statement" },
  ];
  render(<RangeSelector label="Range" options={labels} value="short" onChange={vi.fn()} />, host);
  await frames();
  expect(indicatorOn("1M")).toBe(true);
  expect(host.querySelector(".tab-underline")?.getAttribute("aria-hidden")).toBe("true");
  render(<RangeSelector label="Range" options={labels} value="long" onChange={vi.fn()} />, host);
  await frames();
  expect(indicatorOn("Since the first statement")).toBe(true);
});
