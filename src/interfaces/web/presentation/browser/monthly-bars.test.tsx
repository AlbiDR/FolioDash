import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { TOUCH_LINGER_MS } from "../charts/inspection/use-plot-scrub";
import { MonthlyBars, type Bar } from "../charts/monthly-bars";
import "../../shared/tokens.css";
import "../../app/styles/controls-and-charts.css";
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

const card = () => host.querySelector(".chart-inspection-tooltip");
// The month being read is named by the date pill; the readout above keeps the latest month.
const readDate = () => host.querySelector(".date-pill-primary")?.textContent ?? null;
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
  expect(readDate()).toBe("1 February 2026");
  svg.dispatchEvent(new PointerEvent("pointercancel", { pointerType: "touch" }));
  await settle();
  expect(readDate()).toBeNull();
  expect(readoutDate()).toBe("1 April 2026");
  expect(card()).toBeNull();
});
