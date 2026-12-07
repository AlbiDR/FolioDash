import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import type { IsoDate } from "../../../../core/values/iso-date";
import type { EuroCents } from "../../../../core/values/money";
import { TOUCH_LINGER_MS } from "../charts/inspection/use-plot-scrub";
import { ChangeTrail } from "../charts/trail/change-trail";
import "../../shared/tokens.css";

const host = document.createElement("div");
host.style.width = "300px";
document.body.append(host);
afterEach(() => {
  vi.useRealTimers();
  render(null, host);
  host.replaceChildren();
});

/** Three synthetic statements, evenly spaced, so each sits at a known share of the plot's width. */
const points = [
  { date: "2026-01-01" as IsoDate, change: 0 as EuroCents },
  { date: "2026-01-31" as IsoDate, change: 5_000 as EuroCents },
  { date: "2026-03-02" as IsoDate, change: -2_000 as EuroCents },
];

const settle = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );

async function draw(): Promise<SVGSVGElement> {
  render(<ChangeTrail label="Year to date" points={points} />, host);
  // Let the first render's effects, including the measured width, run as they have before anyone can point.
  await settle();
  await settle();
  const svg = host.querySelector<SVGSVGElement>(".change-trail-plot svg");
  if (svg === null) throw new Error("The trail is missing");
  return svg;
}

function point(svg: SVGSVGElement, type: string, share: number, pointerType: string): void {
  const box = svg.getBoundingClientRect();
  svg.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      pointerType,
      clientX: box.left + box.width * share,
      clientY: box.top + box.height / 2,
      button: 0,
      buttons: 1,
    }),
  );
}

const reading = () => host.querySelector(".change-trail")?.classList.contains("reading");
const spoken = () => host.querySelector("input")?.getAttribute("aria-valuetext") ?? "";

it("follows a mouse while it hovers and lets go when it leaves", async () => {
  const svg = await draw();
  point(svg, "pointermove", 0.5, "mouse");
  await settle();
  expect(reading()).toBe(true);
  expect(spoken()).toContain("31 January 2026");
  svg.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
  await settle();
  expect(reading()).toBe(false);
});

it("shows what a finger reads while it touches, for a moment after it lifts, and then lets go", async () => {
  const svg = await draw();
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  point(svg, "pointerdown", 0.02, "touch");
  point(svg, "pointermove", 0.5, "touch");
  await settle();
  expect(reading()).toBe(true);
  expect(spoken()).toContain("31 January 2026");
  point(svg, "pointerup", 0.5, "touch");
  // A finger leaves the plot as it lifts: the reading stays long enough to be read.
  svg.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "touch" }));
  await settle();
  expect(reading()).toBe(true);
  vi.advanceTimersByTime(TOUCH_LINGER_MS);
  await settle();
  expect(reading()).toBe(false);
  expect(spoken()).toContain("2 March 2026");
});

it("lets a touch reading go at once when the touch is cancelled, the page scrolls or the reader taps elsewhere", async () => {
  const svg = await draw();
  const ends: readonly (() => void)[] = [
    () => svg.dispatchEvent(new PointerEvent("pointercancel", { pointerType: "touch" })),
    () => document.dispatchEvent(new Event("scroll")),
    () => document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })),
  ];
  for (const end of ends) {
    point(svg, "pointerdown", 0.5, "touch");
    point(svg, "pointerup", 0.5, "touch");
    await settle();
    expect(reading()).toBe(true);
    end();
    await settle();
    expect(reading()).toBe(false);
  }
});

it("keeps a statement chosen with the slider until Escape clears it", async () => {
  const svg = await draw();
  const slider = host.querySelector("input");
  if (slider === null) throw new Error("The slider is missing");
  slider.value = "1";
  slider.dispatchEvent(new Event("input", { bubbles: true }));
  await settle();
  expect(spoken()).toContain("31 January 2026");
  // A touch elsewhere on the page does not clear a choice made with the slider.
  document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" }));
  point(svg, "pointercancel", 0.5, "touch");
  await settle();
  expect(spoken()).toContain("31 January 2026");
  slider.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await settle();
  expect(reading()).toBe(false);
  expect(spoken()).toContain("2 March 2026");
});
