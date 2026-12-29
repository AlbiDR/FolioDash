// A period or a step of the points is another line. It must glide into its own shape along the whole move and never
// change at the end of it, where the chart used to swap one drawing for the other in a single frame.
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { LineChart } from "../charts/line-chart";
import type { ChartSeries } from "../charts/line-chart-geometry";
import { heightsWithin, readShape } from "../charts/motion/line-shape";
import { PrivacyProvider } from "../privacy/privacy";
import "../../shared/tokens.css";
import "../charts/charts.css";
import "../charts/chart-arrival.css";

const host = document.createElement("div");
host.style.width = "720px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  vi.restoreAllMocks();
});

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const history = (from: number, every: number): ChartSeries[] => [
  {
    id: "value",
    label: "Value",
    points: Array.from({ length: 361 }, (_, day) => day)
      .filter((day) => day >= from && (day % every === 0 || day === 360))
      .map((day) => ({ time: START + day * DAY, value: 1000 + day + 150 * Math.sin(day) })),
  },
];
const noop = (): void => undefined;
const steps = ["day", "month"].map((id) => ({ id, label: id }));
const frame = (): Promise<void> =>
  new Promise((done) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        done();
      });
    });
  });

function draw(period: string, from: number, step: "day" | "month", hidden = false): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <LineChart
        id="density"
        title="Performance"
        description="A synthetic history."
        updateKey={period}
        interval={{ value: step, options: steps, onChange: noop }}
        rings="always"
        fillFirst
        series={history(from, step === "day" ? 1 : 30)}
        formatTime={(time) => new Date(time).toISOString().slice(0, 10)}
        formatValue={(value) => value.toFixed(0)}
        emptyMessage="Nothing"
      />
    </PrivacyProvider>,
    host,
  );
}

const layers = (): SVGGElement[] =>
  [...host.querySelectorAll<SVGGElement>(".plot-sweep")].map((sweep) => sweep.parentNode as SVGGElement);
const camera = (): Animation | undefined => layers().at(-1)?.getAnimations()[0];
const settledLine = (): string => layers().at(-1)?.querySelector("path.line")?.getAttribute("d") ?? "";

/** The line as it is drawn now, at places across the plot: what every layer shows, by its opacity and its place. */
function shown(): number[] {
  const seen = layers().flatMap((layer) => {
    const { opacity, transform } = getComputedStyle(layer);
    const map = new DOMMatrix(transform === "none" ? undefined : transform);
    const shape = readShape([...layer.querySelectorAll("path.line")].map((path) => path.getAttribute("d") ?? ""));
    return shape.length === 0 ? [] : [{ opacity: Number(opacity), map, shape }];
  });
  return Array.from({ length: 60 }, (_, index) => 40 + index * 10).map((x) => {
    let height = 0;
    for (const { opacity, map, shape } of seen) {
      const at = (x - map.e) / map.a;
      const piece = shape.find((entry) => entry.start <= at && entry.end >= at);
      if (piece === undefined) continue;
      height += opacity * (map.d * heightsWithin(piece, at, at)[0] + map.f);
    }
    return height;
  });
}
const furthest = (left: readonly number[], right: readonly number[]): number =>
  Math.max(...left.map((height, index) => Math.abs(height - (right[index] ?? 0))));

async function at(share: number): Promise<number[]> {
  for (const layer of layers())
    for (const animation of layer.getAnimations()) {
      animation.pause();
      animation.currentTime = share * Number(animation.effect?.getTiming().duration);
    }
  // The line follows the camera in a frame callback of its own, which may come after this one: a second frame has it.
  await frame();
  await frame();
  return shown();
}

/** Until the camera has started. The chart measures itself first, which takes a busy machine more than one frame. */
async function takeOff(): Promise<void> {
  for (let count = 0; count < 60 && camera() === undefined; count++) await frame();
}

/** Until the first drawing rests: a busy machine measures the chart late, and a change before that has no line to start from. */
async function drawn(): Promise<void> {
  // The labels' font starts loading with the first drawing. Once it is there the chart measures them again, which ends a
  // move that has already begun.
  await frame();
  await document.fonts.ready;
  const line = (): string => host.querySelector(".chart-series")?.innerHTML ?? "";
  for (let still = 0, count = 0, before = ""; still < 3 && count < 120; count++) {
    await frame();
    still = line() !== "" && line() === before && camera() === undefined ? still + 1 : 0;
    before = line();
  }
}

async function settle(): Promise<void> {
  camera()?.finish();
  await frame();
}

type Drawing = [period: string, from: number, step: "day" | "month"];
it.each<[string, Drawing, Drawing]>([
  ["a shorter period with finer points", ["All", 0, "month"], ["1M", 240, "day"]],
  ["a longer period with coarser points", ["1M", 240, "day"], ["All", 0, "month"]],
  ["another step on the same period", ["All", 0, "day"], ["All", 0, "month"]],
])("glides the line into its own shape along the way: %s", async (_, before, after) => {
  draw(...before);
  await drawn();
  const old = shown();
  draw(...after);
  await takeOff();
  expect(camera()).toBeDefined();
  // The first frame is the old line, and the last is the new one: neither end of the move changes anything.
  expect(furthest(old, await at(0))).toBeLessThan(1);
  const last = await at(0.995);
  await settle();
  expect(furthest(last, shown())).toBeLessThan(1);
  expect(host.querySelector(".camera-ghost, [data-morphing]")).toBeNull();
});

it("leaves exactly the drawing the chart computed, and starts a second press from what is drawn", async () => {
  draw("1M", 240, "day");
  await frame();
  await settle();
  const own = settledLine();
  const dots = host.querySelectorAll("circle").length;
  draw("All", 0, "month");
  await frame();
  const midway = await at(0.5);
  camera()?.play();
  draw("1M", 240, "day");
  await frame();
  expect(furthest(midway, await at(0))).toBeLessThan(1.5);
  await settle();
  expect(settledLine()).toBe(own);
  expect(host.querySelectorAll("circle")).toHaveLength(dots);
  expect(host.querySelector(".chart-series [style*=opacity]")).toBeNull();
});

it("changes at once under reduced motion", async () => {
  draw("All", 0, "month");
  await frame();
  await settle();
  const real = window.matchMedia.bind(window);
  vi.spyOn(window, "matchMedia").mockImplementation((query) => {
    const list = real(query);
    if (query.includes("prefers-reduced-motion")) Object.defineProperty(list, "matches", { value: true });
    return list;
  });
  draw("1M", 240, "day");
  await frame();
  expect(camera()).toBeUndefined();
  expect(host.querySelector(".camera-ghost, [data-morphing]")).toBeNull();
});

it("carries no amount while amounts are hidden", async () => {
  draw("All", 0, "month", true);
  await frame();
  await settle();
  draw("1M", 240, "day", true);
  await frame();
  await at(0.4);
  expect(camera()).toBeDefined();
  expect(host.querySelector(".chart-plot [data-value]")).toBeNull();
});

/** How strongly each label of the axes is drawn, by the value or the date it names. */
function labels(): Map<string, number> {
  const ticks = [...host.querySelectorAll<SVGElement>("[data-tick], [data-axis-key]")];
  return new Map(
    ticks
      .filter((tick) => tick.getAttribute("visibility") !== "hidden")
      .map((tick) => [tick.dataset["tick"] ?? tick.dataset["axisKey"] ?? "", Number(getComputedStyle(tick).opacity)]),
  );
}
function holdLabels(share: number): void {
  for (const tick of host.querySelectorAll("[data-tick], [data-axis-key]"))
    for (const animation of tick.getAnimations()) {
      animation.pause();
      animation.currentTime = share * Number(animation.effect?.getTiming().duration);
    }
}

it("goes on with the names of the axes as strong as they are drawn when a second press turns the move round", async () => {
  draw("1M", 240, "day");
  await drawn();
  draw("All", 0, "month");
  await takeOff();
  holdLabels(0.3);
  await at(0.3);
  const midway = labels();
  expect([...midway.values()].some((opacity) => opacity > 0 && opacity < 0.9)).toBe(true);
  const first = camera();
  first?.play();
  draw("1M", 240, "day");
  for (let count = 0; count < 60 && (camera() === undefined || camera() === first); count++) await frame();
  holdLabels(0);
  const now = labels();
  expect(now.size).toBeGreaterThan(0);
  for (const [name, opacity] of now) expect(Math.abs(opacity - (midway.get(name) ?? 0)), name).toBeLessThan(0.02);
});

it("starts the color under the line at the line's lower edge, still and on the way", async () => {
  const cutAndLine = (): readonly string[][] =>
    ["path.area-cut", "path.line"].map((kind) =>
      [...(layers().at(-1)?.querySelectorAll(kind) ?? [])].flatMap((path) => {
        const { strokeWidth, vectorEffect } = getComputedStyle(path);
        return [path.getAttribute("d") ?? "", strokeWidth, vectorEffect];
      }),
    );
  draw("All", 0, "month");
  await drawn();
  const [stillCut, stillLine] = cutAndLine();
  expect(stillLine).not.toEqual([]);
  expect(stillCut).toEqual(stillLine);
  draw("1M", 240, "day");
  await takeOff();
  await at(0.4);
  const [movingCut, movingLine] = cutAndLine();
  expect(movingLine).not.toEqual(stillLine);
  expect(movingCut).toEqual(movingLine);
});
