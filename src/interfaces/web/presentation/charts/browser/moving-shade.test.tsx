// The app loads preact/compat, so the chart is tested with it.
import "preact/compat";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { dailyCurve } from "../curve/daily-curve";
import { estimatedGaps } from "../estimate/estimated-gap";
import { LineChart } from "../line-chart";
import type { ChartSeries } from "../line-chart-geometry";
import { tryShade } from "../plot/moving-shade";
import { PrivacyProvider } from "../../privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../charts.css";

const host = document.createElement("div");
host.className = "shell";
host.style.width = "600px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  vi.restoreAllMocks();
});

async function draw(days: number): Promise<void> {
  const recorded = [
    {
      time: Date.UTC(2026, 0, 1),
      valueCents: 100_000,
      netInvestedCents: 90_000,
    },
    {
      time: Date.UTC(2026, 0, 1 + days),
      valueCents: 104_000,
      netInvestedCents: 90_000,
    },
  ];
  const paths = estimatedGaps(recorded);
  const points = recorded.map(({ time, valueCents }) => ({
    time,
    value: valueCents / 100,
  }));
  const series: ChartSeries[] = [{ id: "value", label: "Value", points }];
  const curve = dailyCurve(paths, series);
  if (curve === null) throw new Error("Expected a curve.");
  await act(() => {
    render(
      <PrivacyProvider hidden={false}>
        <LineChart
          id="t"
          title="Performance"
          description="Synthetic values"
          series={series}
          curves={new Map([["value", curve]])}
          estimatedIntervals={paths}
          estimateObservations={series}
          fillFirst
          updateKey={String(days)}
          formatTime={(time) => new Date(time).toISOString().slice(0, 10)}
          formatValue={String}
          emptyMessage="Nothing to plot"
        />
      </PrivacyProvider>,
      host,
    );
  });
}
const moving = (): boolean => host.querySelector(".chart-lines[clip-path]") !== null;
const canvas = (): HTMLCanvasElement => host.querySelector(".area-moving canvas") as HTMLCanvasElement;
const hidden = (name: string): boolean => host.querySelector(name)?.getAttribute("display") === "none";
const still = async (): Promise<void> => {
  await vi.waitFor(() => {
    expect(moving()).toBe(false);
    expect(host.querySelector(".area-fill")?.getAttribute("d")).toBeTruthy();
  }, 4000);
};
/** A trial on a device where each drawing takes `ms`. */
const deviceOf = (ms: number): Promise<void> => {
  let clock = 0;
  return tryShade(() => (clock += ms));
};
const expectAtRest = (): void => {
  expect(hidden(".area-shade")).toBe(false);
  expect(hidden(".area-moving")).toBe(true);
  expect(canvas().width).toBe(0);
};

it("lays the shading on a canvas while the period changes, and gives the place back at rest", async () => {
  await deviceOf(1);
  await draw(30);
  await still();
  expectAtRest();
  const before = host.querySelector(".area-fill")?.getAttribute("d");
  await draw(300);
  await vi.waitFor(() => {
    expect(hidden(".area-moving")).toBe(false);
  });
  expect(hidden(".area-shade")).toBe(true);
  const { width, height } = canvas();
  const context = canvas().getContext("2d") as CanvasRenderingContext2D;
  const colors: Uint8ClampedArray = context.getImageData(0, 0, width, height).data;
  let strongest = 0;
  for (let index = 3; index < colors.length; index += 4) strongest = Math.max(strongest, colors[index] ?? 0);
  // Colored, and nowhere stronger than the shading is at rest (area-shade.ts, STRONGEST).
  expect(strongest).toBeGreaterThan(40);
  expect(strongest).toBeLessThanOrEqual(Math.ceil(0.3 * 255) + 1);
  await still();
  expectAtRest();
  expect(host.querySelector(".area-fill")?.getAttribute("d")).not.toBe(before);
});

it("keeps the shading itself where a browser gives no canvas", async () => {
  await deviceOf(1);
  await draw(30);
  await still();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  await draw(300);
  expect(moving()).toBe(true);
  expect(hidden(".area-shade")).toBe(false);
  await still();
  expectAtRest();
});

it("keeps the shading itself where a canvas is slow", async () => {
  await deviceOf(20);
  await draw(30);
  await still();
  await draw(300);
  expect(moving()).toBe(true);
  expect(hidden(".area-shade")).toBe(false);
  expect(hidden(".area-moving")).toBe(true);
  await still();
  expectAtRest();
});
