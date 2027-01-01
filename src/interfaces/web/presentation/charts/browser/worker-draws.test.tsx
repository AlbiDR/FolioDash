// In Safari on a Mac a worker draws a moving chart on a canvas over it, and the page's own drawing waits unseen
// (worker/hand-over.ts). Only there can this be tested: every other engine, WebKit on Linux included, draws in the page.
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { LineChart } from "../line-chart";
import { straightCurve } from "./straight-curve";
import { PrivacyProvider } from "../../privacy/privacy";
import "../../../shared/tokens.css";
import "../charts.css";

const host = document.createElement("div");
host.style.width = "720px";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const points = Array.from({ length: 361 }, (_, day) => ({
  time: START + day * DAY,
  value: 1000 + day + 150 * Math.sin(day / 9),
}));
const curves = new Map([["value", straightCurve(points)]]);

function draw(from: number): void {
  render(
    <PrivacyProvider hidden={false}>
      <LineChart
        id="worker"
        title="Performance"
        description="A synthetic history."
        updateKey={String(from)}
        fillFirst
        series={[{ id: "value", label: "Value", points: points.slice(from) }]}
        curves={curves}
        formatTime={(time) => new Date(time).toISOString().slice(0, 10)}
        formatValue={(value) => value.toFixed(0)}
        emptyMessage="Nothing"
      />
    </PrivacyProvider>,
    host,
  );
}

const canvas = () => host.querySelector(".chart-moving") as HTMLCanvasElement;
const layer = () => host.querySelector(".plot-sweep")?.parentNode as SVGGElement;
const line = () => layer().querySelector("path.line")?.getAttribute("d") ?? "";
const covered = () => canvas().style.visibility === "visible";
const moving = () => layer().getAnimations().length > 0;

/** How many pixels of the canvas hold any ink. */
function ink(): number {
  const copy = document.createElement("canvas");
  [copy.width, copy.height] = [canvas().width, canvas().height];
  const context = copy.getContext("2d") as CanvasRenderingContext2D;
  context.drawImage(canvas(), 0, 0);
  const { data } = context.getImageData(0, 0, copy.width, copy.height);
  return data.filter((value, index) => index % 4 === 3 && value > 0).length;
}

const byWorker =
  CSS.supports("font", "-apple-system-body") && "transferControlToOffscreen" in HTMLCanvasElement.prototype;

it.skipIf(!byWorker)("hands a moving chart to the worker, and gives the page its exact drawing back", async () => {
  draw(240);
  await document.fonts.ready;
  await vi.waitFor(() => {
    expect(line()).not.toBe("");
  });
  let from = 240;
  // The worker answers once it has measured the device; until then the page draws, so the period is changed again.
  await vi.waitFor(
    async () => {
      await vi.waitFor(() => {
        expect(moving()).toBe(false);
      });
      from = from === 240 ? 0 : 240;
      draw(from);
      await vi.waitFor(() => {
        expect(covered()).toBe(true);
      }, 400);
    },
    { timeout: 12_000, interval: 50 },
  );
  // The page's own lines make way, or each would be seen twice.
  expect(layer().style.opacity).toBe("0");
  await vi.waitFor(() => {
    expect(ink()).toBeGreaterThan(500);
  });
  expect(covered()).toBe(true);

  await vi.waitFor(() => {
    expect(moving()).toBe(false);
    expect(covered()).toBe(false);
  }, 3000);
  expect(layer().style.opacity).toBe("");
  const after = line();
  render(null, host);
  draw(from);
  // The same period drawn with no movement before it.
  await vi.waitFor(() => {
    expect(line()).toBe(after);
  });
});
