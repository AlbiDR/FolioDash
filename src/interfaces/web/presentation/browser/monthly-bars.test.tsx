import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { TOUCH_HOLD_MS, TOUCH_LINGER_MS } from "../charts/inspection/use-plot-scrub";
import { DOUBLE_PRESS_MS } from "../../shared/controls/actions/stray-press";
import { MonthlyBars, type Bar } from "../charts/monthly-bars";
import "../../shared/tokens.css";
import "../../app/styles/controls-and-charts.css";
import "../charts/charts.css";
import "../charts/bars.css";

const host = document.createElement("div");
host.style.width = "360px";
document.body.append(host);
afterEach(() => {
  vi.useRealTimers();
  render(null, host);
  host.replaceChildren();
});

/** Three synthetic months; the middle one has no figure. */
const bars: Bar[] = [
  { key: "a", label: "Jan 26", name: { date: "1 February 2026", kind: "January 2026 close" }, value: 120 },
  { key: "b", label: "Feb 26", name: { date: "1 March 2026", kind: "February 2026 close" }, value: null },
  { key: "c", label: "Mar 26", name: { date: "1 April 2026", kind: "March 2026 close" }, value: -40 },
];

function draw(): SVGSVGElement {
  render(
    <MonthlyBars
      id="t"
      title="Change in gain"
      description="Synthetic change in gain by month"
      bars={bars}
      formatValue={(value) => `${String(value)} EUR`}
    />,
    host,
  );
  const svg = host.querySelector<SVGSVGElement>(".bars-svg");
  if (svg === null) throw new Error("The bars are missing");
  return svg;
}

/** Points at the middle of a month's band, in the way a mouse, pen or finger would. */
function point(svg: SVGSVGElement, type: string, month: number, pointerType: string): void {
  const box = svg.getBoundingClientRect();
  const band = (360 - 12) / bars.length;
  const x = box.left + ((6 + band * (month + 0.5)) * box.width) / 360;
  svg.dispatchEvent(
    new PointerEvent(type, { bubbles: true, pointerType, clientX: x, clientY: box.top + 10, button: 0, buttons: 1 }),
  );
}

// What fades out after a reading is no longer read.
const card = () => host.querySelector(".chart-reading:not(.leaving) .chart-inspection-tooltip");
// The month being read is named by the date pill; the readout above keeps the latest month.
const readDate = () => host.querySelector(".chart-reading:not(.leaving) .date-pill-primary")?.textContent ?? null;
const readoutDate = () => host.querySelector(".chart-readout-date")?.textContent;
const settle = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );

it("is read like the line charts: no control of its own inside the plot", () => {
  const svg = draw();
  expect(svg.getAttribute("role")).toBe("img");
  expect(svg.querySelectorAll("[tabindex], [role='button'], [aria-pressed]")).toHaveLength(0);
  // The month slider is the one keyboard path.
  expect(host.querySelector<HTMLInputElement>("input[type='range']")?.getAttribute("aria-label")).toContain("month");
});

it("follows a mouse while it hovers and lets go when it leaves", async () => {
  const svg = draw();
  // Let the first render's effects run, as they have before anyone can point.
  await settle();
  point(svg, "pointermove", 0, "mouse");
  await settle();
  expect(readDate()).toBe("1 February 2026");
  expect(card()).not.toBeNull();
  // Each fact once: the card has no date, and the readout keeps the latest month instead of repeating the card's.
  expect(card()?.textContent).not.toContain("February");
  expect(readoutDate()).toBe("1 April 2026");
  svg.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
  await settle();
  expect(readDate()).toBeNull();
  expect(readoutDate()).toBe("1 April 2026");
  expect(card()).toBeNull();
});

it("shows the month a finger reads for a moment after it lifts, and lets go at once when the touch is cancelled", async () => {
  const svg = draw();
  await settle();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  point(svg, "pointerdown", 0, "touch");
  point(svg, "pointermove", 1, "touch");
  point(svg, "pointerup", 1, "touch");
  svg.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "touch" }));
  await settle();
  // A month with no figure can still be read.
  expect(readDate()).toBe("1 March 2026");
  expect(card()).not.toBeNull();
  vi.advanceTimersByTime(TOUCH_LINGER_MS);
  await settle();
  expect(readDate()).toBeNull();
  expect(card()).toBeNull();

  point(svg, "pointerdown", 0, "touch");
  await settle();
  // A finger that has just landed may be about to scroll.
  expect(readDate()).toBeNull();
  vi.advanceTimersByTime(TOUCH_HOLD_MS);
  await settle();
  expect(readDate()).toBe("1 February 2026");
  svg.dispatchEvent(new PointerEvent("pointercancel", { pointerType: "touch" }));
  await settle();
  expect(readDate()).toBeNull();
  expect(readoutDate()).toBe("1 April 2026");
  expect(card()).toBeNull();
});

/** Checks the months a card on a phone 390 wide names under `count` closed months and the one in progress, from month `first` of 2025. */
async function expectNamed(count: number, first: number, named: readonly string[]): Promise<void> {
  const words = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const months: Bar[] = Array.from({ length: count + 1 }, (_, index) => {
    const at = 2025 * 12 + first + index;
    const label = `${words[at % 12] ?? ""} ${String(Math.floor(at / 12) - 2000)}`;
    return { key: label, label, month: at, name: { date: label, kind: "close" }, value: 100 };
  });
  host.style.width = "326px";
  render(
    <MonthlyBars
      id="t"
      title="Change in gain"
      description="Synthetic change in gain by month"
      bars={months}
      pendingKey={months.at(-1)?.key ?? ""}
      formatValue={(value) => `${String(value)} EUR`}
      formatAxisValue={(value) => `+${String(value)}`}
    />,
    host,
  );
  // The labels are placed once their glyphs are measured in the page's own font.
  await expect
    .poll(
      () => [...host.querySelectorAll('.chart-time-axis text[visibility="visible"]')].map((label) => label.textContent),
      { timeout: 5000 },
    )
    .toEqual(named);
  host.style.width = "360px";
}

it("names the months on a phone at one even step back from the latest", async () => {
  await expectNamed(5, 0, ["Jan 25", "Feb 25", "Mar 25", "Apr 25", "May 25"]);
  await expectNamed(17, -1, ["Jan 25", "Apr 25", "Jul 25", "Oct 25", "Jan 26", "Apr 26"]);
  await expectNamed(28, 0, ["Apr 25", "Oct 25", "Apr 26", "Oct 26", "Apr 27"]);
  // Past three years only Januaries are named, and every second one when each does not fit.
  await expectNamed(59, 0, ["Jan 25", "Jan 27", "Jan 29"]);
});

it("reads nothing under a finger that scrolls the page past the bars, and reads a tap", async () => {
  const svg = draw();
  await settle();
  const box = svg.getBoundingClientRect();
  const finger = (type: string, y: number): void => {
    svg.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerType: "touch", clientX: box.left + 40, clientY: box.top + y }),
    );
  };
  const seen: (string | null)[] = [];
  finger("pointerdown", 80);
  for (const y of [74, 66, 58]) {
    finger("pointermove", y);
    await settle();
    seen.push(readDate());
  }
  // A slow scroll takes longer than a rest does.
  await new Promise((resolve) => setTimeout(resolve, TOUCH_HOLD_MS + 50));
  seen.push(readDate());
  finger("pointercancel", 58);
  await settle();
  expect(seen).toEqual([null, null, null, null]);

  finger("pointerdown", 60);
  finger("pointerup", 60);
  await settle();
  expect(readDate()).toBe("1 February 2026");

  // Nor does a scroll that starts while the last reading still shows move that reading.
  const other = (type: string, y: number): void => {
    svg.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerType: "touch", clientX: box.right - 20, clientY: box.top + y }),
    );
  };
  other("pointerdown", 80);
  other("pointermove", 70);
  await settle();
  expect(readDate()).toBe("1 February 2026");
  other("pointercancel", 70);
  await settle();
  expect(readDate()).toBeNull();
});

/** The bars as a card shows them, telling which month is chosen. */
function drawTelling(told: (key: string | null) => void, chosen: string | null = null): SVGSVGElement {
  render(
    <MonthlyBars
      id="t"
      title="Change in gain"
      description="Synthetic change in gain by month"
      bars={bars}
      chosen={chosen}
      onChoose={told}
      formatValue={(value) => `${String(value)} EUR`}
    />,
    host,
  );
  return host.querySelector(".bars-svg") as SVGSVGElement;
}

it("keeps a month chosen by a double click, and lets it go on a later press", async () => {
  // Every choice in the order it was told. A choice is told after the frame that draws it, so it is waited for.
  const told: (string | null)[] = [];
  const svg = drawTelling((key) => told.push(key));
  await settle();
  const box = svg.getBoundingClientRect();
  const click = async (across: number): Promise<void> => {
    svg.dispatchEvent(
      new MouseEvent("click", { bubbles: true, clientX: box.left + box.width * across, clientY: box.top + 10 }),
    );
    await settle();
    await settle();
  };
  await click(0.15);
  await click(0.15);
  // A quick press on another month is a choice of its own, and the second half of the double click told nothing.
  await click(0.85);
  await expect.poll(() => told).toEqual([null, "a", "c"]);
  await new Promise((resolve) => setTimeout(resolve, DOUBLE_PRESS_MS));
  await click(0.85);
  await expect.poll(() => told).toEqual([null, "a", "c", null]);
});

it("starts with the month kept from the last visit and never reports another", async () => {
  const told: (string | null)[] = [];
  const svg = drawTelling((key) => told.push(key), "a");
  expect(svg.hasAttribute("data-chosen")).toBe(true);
  await settle();
  await settle();
  expect(new Set(told)).toEqual(new Set(["a"]));
});
