// The app loads preact/compat, so the chart is tested with it.
import "preact/compat";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import { type DailyCurve, dailyCurve } from "../curve/daily-curve";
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

it("has a ring on every day while they have room, and none where they do not", async () => {
  await draw(history(31), "day");
  await settled();
  expect(rings("statement") + rings("estimate")).toBe(31);
  await draw(history(91), "day", "3M");
  await settled();
  expect(rings("statement") + rings("estimate")).toBe(91);
  await draw(history(365), "day", "1Y");
  await settled();
  expect(rings("statement") + rings("estimate")).toBe(0);
});

it("draws another line for another step, and keeps every ring on it on the way there", async () => {
  const chart = history(7);
  const daily = chart.curves.get("value") as DailyCurve;
  // By Week the priced day is no point, so the line goes straight past it.
  const straight = daily.value.map((_, day) => 1000 + (day * 40) / 7);
  const byWeek = { ...chart, curves: new Map([["value", { ...daily, value: straight, before: straight, daily }]]) };
  const line = (): SVGPathElement => host.querySelector("[data-curve]") as SVGPathElement;
  await draw(byWeek, "week");
  await settled();
  const before = line().getAttribute("d");
  await draw(chart, "day");
  const drawings = new Set<string>();
  for (let frame = 0; frame < 20; frame += 1) {
    drawings.add(line().getAttribute("d") ?? "");
    const length = line().getTotalLength();
    const places = Array.from({ length: 800 }, (_, at) => line().getPointAtLength((length * at) / 799));
    for (const ring of host.querySelectorAll("[data-ring]"))
      for (const [, x = "", y = "", reach = ""] of (ring.getAttribute("d") ?? "").matchAll(
        /M([\d.]+),([\d.]+)a([\d.]+)/gu,
      )) {
        const [cx, cy] = [Number(x) + Number(reach), Number(y)];
        expect(Math.min(...places.map((place) => Math.hypot(place.x - cx, place.y - cy)))).toBeLessThan(1);
      }
    await new Promise(requestAnimationFrame);
  }
  await settled();
  expect(line().getAttribute("d")).not.toBe(before);
  expect(drawings.size).toBeGreaterThan(3);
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
