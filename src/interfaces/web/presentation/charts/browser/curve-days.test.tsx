// The app loads preact/compat, so the chart is tested with it.
import "preact/compat";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import "./page-draws";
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

/** Until the change of the chart is over: the lines are clipped to the plot for as long as they move. */
async function settled(): Promise<void> {
  const wait = (time: number): Promise<unknown> => new Promise((resolve) => setTimeout(resolve, time));
  await wait(100);
  for (let count = 0; count < 100 && host.querySelector(".chart-lines[clip-path]") !== null; count += 1) await wait(20);
  await wait(50);
}
const dots = (kind: string): number =>
  [...host.querySelectorAll(`[data-dot$="-${kind}-edge"]`)].reduce(
    (count, dot) => count + (dot.getAttribute("d") ?? "").split("M").length - 1,
    0,
  );
const lastDate = (): number => {
  const labels = [...host.querySelectorAll('.chart-time-axis text[visibility="visible"]:not([data-ghost])')];
  return labels.at(-1)?.getBoundingClientRect().left ?? NaN;
};

it("marks every day by Day, and says which value is a price and which an estimate, however long the period", async () => {
  for (const [days, updateKey] of [
    [7, "1W"],
    [91, "3M"],
    [1200, "All"],
  ] as const) {
    await draw(history(days), "day", updateKey);
    await settled();
    // The two statements are the ends of the line, which have solid dots of their own.
    expect(dots("statement"), updateKey).toBe(0);
    expect(dots("market"), updateKey).toBe(1);
    // Every other day, except where two of them would stand in one place.
    if (days < 1200) expect(dots("estimate"), updateKey).toBe(days - 2);
    else expect(dots("estimate"), updateKey).toBeGreaterThan(500);
    expect(dots("estimate"), updateKey).toBeLessThan(1200);
    expect(host.querySelectorAll("circle.is-first"), updateKey).toHaveLength(1);
  }
});

it("marks only the points of the step by Week, an estimate and a price each with its own dot", async () => {
  const whole = history(28);
  const curve = whole.curves.get("value") as DailyCurve;
  const point = (day: number, more: object) => ({ time: at(day), value: curve.value[day] as number, ...more });
  const points = [
    point(0, {}),
    point(7, { role: "estimate", detail: "Estimated" }),
    point(14, { role: "estimate", detail: "Market" }),
    point(21, { role: "close" }),
    point(28, {}),
  ];
  await draw({ ...whole, series: [{ id: "value", label: "Value", points }] }, "week", "1M");
  await settled();
  expect([dots("estimate"), dots("market"), dots("statement")]).toEqual([1, 1, 1]);
});

it("runs through the days on which nothing is held with no dot", async () => {
  const chart = history(28);
  const series = chart.series.map((entry) => ({ ...entry, idle: [{ from: at(10), to: at(19) }] }));
  await draw({ ...chart, series }, "day", "1M");
  await settled();
  expect(dots("market")).toBe(1);
  expect(dots("estimate")).toBe(26 - 10);
});

it("draws another line for another step, and keeps every dot on it on the way there", async () => {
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
    for (const dot of host.querySelectorAll('[data-dot$="-edge"]'))
      for (const [, x, y] of (dot.getAttribute("d") ?? "").matchAll(/M([\d.]+),([\d.]+)h/gu)) {
        const [cx, cy] = [Number(x), Number(y)];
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

it("begins the line with its solid dot on every frame of another period, on an estimate too", async () => {
  const chart = history(91);
  const daily = chart.curves.get("value") as DailyCurve;
  // A month that begins between two statements, on an estimate.
  const from = at(60);
  const begins = { time: from, value: daily.value[60] as number, detail: "Estimated", offStep: true as const };
  const month = {
    ...chart,
    series: chart.series.map((entry) => ({ ...entry, points: [begins, ...entry.points.slice(-1)] })),
  };
  const dot = (): Element => host.querySelector("circle.is-first") as Element;
  const apart = (): number => {
    const start = (host.querySelector("[data-curve]") as SVGPathElement).getPointAtLength(0);
    return Math.hypot(start.x - Number(dot().getAttribute("cx")), start.y - Number(dot().getAttribute("cy")));
  };
  await draw(chart, "day", "All");
  await settled();
  for (const [next, key] of [
    [month, "1M"],
    [chart, "All"],
  ] as const) {
    const before = dot();
    await draw(next, "day", key);
    expect(dot()).toBe(before);
    for (let frame = 0; frame < 20; frame += 1) {
      expect(dot().getAttribute("visibility")).not.toBe("hidden");
      expect(apart()).toBeLessThan(0.5);
      await new Promise(requestAnimationFrame);
    }
    await settled();
    expect(apart()).toBeLessThan(0.5);
  }
});

/** The last week of a long history, seen on the same curve as all of it. */
function lastWeek(whole: ReturnType<typeof history>, days: number) {
  const curve = whole.curves.get("value") as DailyCurve;
  const points = [days - 7, days].map((day) => ({ time: at(day), value: curve.value[day] ?? null }));
  return { ...whole, paths: [], series: [{ id: "value", label: "Value", points }] };
}

it("keeps the words of every date inside the plot while the period changes by a lot, and at once", async () => {
  const whole = history(1200);
  const week = lastWeek(whole, 1200);
  await draw(whole, "day", "All");
  await settled();
  let seen = 0;
  for (const [chart, key] of [
    [week, "1W"],
    [whole, "All"],
    [week, "1W"],
  ] as const) {
    await draw(chart, "day", key);
    // The second change is chosen while the first is still under way.
    for (let frame = 0; frame < (key === "All" ? 12 : 40); frame += 1) {
      const plot = (host.querySelector(".chart-svg") as SVGSVGElement).getBoundingClientRect();
      for (const label of host.querySelectorAll('.chart-time-axis text[visibility="visible"]')) {
        if (Number(getComputedStyle(label).opacity) < 0.02) continue;
        const { left, right } = label.getBoundingClientRect();
        seen += 1;
        expect(left, label.textContent).toBeGreaterThan(plot.left - 1);
        expect(right, label.textContent).toBeLessThan(plot.right + 1);
      }
      await new Promise(requestAnimationFrame);
    }
  }
  expect(seen).toBeGreaterThan(50);
});

it("draws a chart out of sight once for a change, and one that is scrolled to from where the change is", async () => {
  const whole = history(1200);
  const week = lastWeek(whole, 1200);
  const spacer = document.createElement("div");
  spacer.style.height = "4000px";
  host.before(spacer);
  try {
    const drawings = async (frames: number): Promise<number> => {
      const line = host.querySelector("[data-curve]") as SVGPathElement;
      const drawn = new Set<string>();
      for (let frame = 0; frame < frames; frame += 1) {
        await new Promise(requestAnimationFrame);
        drawn.add(line.getAttribute("d") ?? "");
      }
      return drawn.size;
    };
    scrollTo(0, 0);
    await draw(whole, "day", "All");
    await settled();
    await draw(week, "day", "1W");
    // Where it was, and where it ends.
    expect(await drawings(60)).toBeLessThanOrEqual(2);
    await settled();
    const unseen = host.querySelector("[data-curve]")?.getAttribute("d");
    await draw(whole, "day", "All");
    await drawings(6);
    host.scrollIntoView();
    expect(await drawings(30)).toBeGreaterThan(4);
    await settled();
    await draw(week, "day", "1W");
    await settled();
    expect(host.querySelector("[data-curve]")?.getAttribute("d")).toBe(unseen);
  } finally {
    spacer.remove();
    scrollTo(0, 0);
  }
});
