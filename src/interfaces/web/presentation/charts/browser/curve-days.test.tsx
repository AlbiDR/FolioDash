// The app loads preact/compat, so the chart is tested with it.
import "preact/compat";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import { dailyCurve } from "../curve/daily-curve";
import { estimatedGaps } from "../estimate/estimated-gap";
import { LineChart } from "../line-chart";
import type { ChartSeries } from "../line-chart-geometry";
import { PrivacyProvider } from "../../privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../charts.css";
import "../../../shared/ui/motion/state-charts.css";

const host = document.createElement("div");
host.className = "shell";
host.style.width = "600px";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const at = (day: number): number => START + day * DAY;

/** Two statements `days` apart, with a published price on day 2 and nothing known on the other days. */
function history(days: number) {
  const recorded = [
    { time: at(0), valueCents: 100_000, netInvestedCents: 90_000 },
    { time: at(days), valueCents: 104_000, netInvestedCents: 90_000 },
  ];
  const price = [{ time: at(2), cents: 101_000, priced: 1, held: 1 }];
  const paths = estimatedGaps(recorded).map((path) => ({ ...path, days: price, known: price }));
  const series: ChartSeries[] = [
    {
      id: "value",
      label: "Value",
      points: recorded.map(({ time, valueCents }) => ({ time, value: valueCents / 100 })),
    },
  ];
  const curve = dailyCurve(paths, series);
  if (curve === null) throw new Error("Expected a curve.");
  return { paths, series, curves: new Map([["value", curve]]) };
}

async function draw(chart: ReturnType<typeof history>, step: "day" | "week", updateKey = "1W"): Promise<void> {
  await act(() => {
    render(
      <PrivacyProvider hidden={false}>
        <LineChart
          id="t"
          title="Performance"
          description="Synthetic values"
          {...chart}
          estimatedIntervals={chart.paths}
          estimateObservations={chart.series}
          marksDays={step === "day"}
          interval={{ value: step, options: [], onChange: () => undefined }}
          updateKey={updateKey}
          formatTime={(time) => new Date(time).toISOString().slice(0, 10)}
          formatValue={String}
          emptyMessage="Nothing to plot"
        />
      </PrivacyProvider>,
      host,
    );
  });
}

const settled = (): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, 700));
const rings = (kind: string): number =>
  [...host.querySelectorAll(`[data-ring$="-${kind}"]`)].reduce(
    (count, ring) => count + (ring.getAttribute("d") ?? "").split("M").length - 1,
    0,
  );
const lastDate = (): number => {
  const labels = [...host.querySelectorAll('.chart-time-axis text[visibility="visible"]:not([data-ghost])')];
  return labels.at(-1)?.getBoundingClientRect().left ?? NaN;
};

it("gives every day of a week a ring by Day, a quieter one where nothing is known, and only the points by Week", async () => {
  const chart = history(7);
  await draw(chart, "day");
  await settled();
  // The first statement and the priced day. The newest value has a solid dot of its own.
  expect(rings("statement")).toBe(2);
  expect(rings("estimate")).toBe(5);
  await draw(chart, "week");
  await settled();
  expect([rings("statement"), rings("estimate")]).toEqual([1, 0]);
});

it("has a ring on every day of a month, and only on the statements of a longer period", async () => {
  await draw(history(31), "day");
  await settled();
  expect(rings("statement") + rings("estimate")).toBe(31);
  await draw(history(60), "day", "3M");
  await settled();
  expect(rings("statement") + rings("estimate")).toBe(1);
});

it("keeps the last date where it stands on every frame of another step", async () => {
  const chart = history(7);
  await draw(chart, "day");
  await settled();
  const before = lastDate();
  expect(before).toBeGreaterThan(0);
  await draw(chart, "week");
  for (let frame = 0; frame < 20; frame += 1) {
    expect(Math.abs(lastDate() - before)).toBeLessThan(0.1);
    await new Promise(requestAnimationFrame);
  }
});
