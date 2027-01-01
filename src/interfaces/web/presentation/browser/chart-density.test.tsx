// A period or a step of the points is another line. It must glide into its own shape along the whole move and never
// change at the end of it, where the chart used to swap one drawing for the other in a single frame.
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import "../charts/browser/page-draws";
import { LineChart } from "../charts/line-chart";
import type { ChartSeries } from "../charts/line-chart-geometry";
import { straightCurve } from "../charts/browser/straight-curve";
import { tryShade } from "../charts/plot/moving-shade";
import { readShape } from "../charts/motion/line-shape";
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
const DAILY = straightCurve(history(0, 1)[0]?.points ?? []);
const CURVES = {
  day: new Map([["value", DAILY]]),
  month: new Map([["value", straightCurve(history(0, 30)[0]?.points ?? [], [], DAILY)]]),
};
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
        dots="always"
        fillFirst
        series={history(from, step === "day" ? 1 : 30)}
        curves={CURVES[step]}
        formatTime={(time) => new Date(time).toISOString().slice(0, 10)}
        formatValue={(value) => value.toFixed(0)}
        emptyMessage="Nothing"
      />
    </PrivacyProvider>,
    host,
  );
}

const layer = (): SVGGElement => host.querySelector(".plot-sweep")?.parentNode as SVGGElement;
/** The clock of the change under way. */
const clock = (): Animation | undefined => layer().getAnimations()[0];
const drawnLine = (): string => layer().querySelector("path.line")?.getAttribute("d") ?? "";
/** What the chart draws only while it moves: the clip of its lines, and the labels of the period before. */
const MOVING = ".chart-lines[clip-path], [data-ghost]";

/** The height of the line as it is drawn now, at places across the plot. */
function shown(): number[] {
  const shape = readShape([drawnLine()]);
  return Array.from({ length: 60 }, (_, index) => 40 + index * 10).map((x) => {
    const piece = shape.find((entry) => entry.start <= x && entry.end >= x);
    if (piece === undefined) return 0;
    const [far, near] = [(x - piece.start) / (piece.end - piece.start), (piece.end - x) / (piece.end - piece.start)];
    const [a, b, c, d] = piece.y;
    return a * near ** 3 + 3 * b * near ** 2 * far + 3 * c * near * far ** 2 + d * far ** 3;
  });
}
const furthest = (left: readonly number[], right: readonly number[]): number =>
  Math.max(...left.map((height, index) => Math.abs(height - (right[index] ?? 0))));

/** Holds the change at a share of its time. A clock that stands still counts as over, so it goes on, imperceptibly. */
async function at(share: number): Promise<number[]> {
  const now = clock();
  if (now !== undefined) {
    now.playbackRate = 1e-6;
    now.currentTime = share * Number(now.effect?.getTiming().duration);
  }
  await frame();
  return shown();
}

/** Until the change has started. The chart measures itself first, which takes a busy machine more than one frame. */
async function takeOff(): Promise<void> {
  for (let count = 0; count < 60 && clock() === undefined; count++) await frame();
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
    still = line() !== "" && line() === before && clock() === undefined ? still + 1 : 0;
    before = line();
  }
}

async function settle(): Promise<void> {
  const now = clock();
  if (now !== undefined) {
    now.playbackRate = 1;
    now.finish();
  }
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
  expect(clock()).toBeDefined();
  // The first frame is the old line, and the last is the new one: neither end of the move changes anything.
  expect(furthest(old, await at(0))).toBeLessThan(1);
  const last = await at(0.998);
  await settle();
  expect(furthest(last, shown())).toBeLessThan(1);
  expect(host.querySelector(MOVING)).toBeNull();
});

it("leaves exactly the drawing the chart computed, and starts a second press from what is drawn", async () => {
  draw("1M", 240, "day");
  await frame();
  await settle();
  const own = drawnLine();
  const dots = host.querySelectorAll("circle").length;
  draw("All", 0, "month");
  await frame();
  const midway = await at(0.5);
  draw("1M", 240, "day");
  await frame();
  expect(furthest(midway, await at(0))).toBeLessThan(1.5);
  await settle();
  expect(drawnLine()).toBe(own);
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
  expect(clock()).toBeUndefined();
  expect(host.querySelector(MOVING)).toBeNull();
});

it("carries no amount while amounts are hidden", async () => {
  draw("All", 0, "month", true);
  await frame();
  await settle();
  draw("1M", 240, "day", true);
  await frame();
  await at(0.4);
  expect(clock()).toBeDefined();
  expect(host.querySelector(".chart-plot [data-value]")).toBeNull();
});

/** How strongly each label of the axes is drawn, by the value or the date it names. */
function labels(): Map<string, number> {
  const ticks = [...host.querySelectorAll<SVGElement>("[data-tick], [data-axis-key]")];
  return new Map(
    ticks
      .filter((tick) => tick.getAttribute("visibility") !== "hidden")
      .map((tick) => [tick.dataset["tick"] ?? tick.dataset["axisKey"] ?? "", Number(tick.dataset["strength"] ?? 1)]),
  );
}

it("goes on with the names of the axes as strong as they are drawn when a second press turns the move round", async () => {
  draw("1M", 240, "day");
  await drawn();
  draw("All", 0, "month");
  await takeOff();
  await at(0.3);
  const midway = labels();
  expect([...midway.values()].some((opacity) => opacity > 0 && opacity < 0.9)).toBe(true);
  const first = clock();
  draw("1M", 240, "day");
  for (let count = 0; count < 60 && (clock() === undefined || clock() === first); count++) await frame();
  await at(0);
  const now = labels();
  expect(now.size).toBeGreaterThan(0);
  for (const [name, opacity] of now) expect(Math.abs(opacity - (midway.get(name) ?? 0)), name).toBeLessThan(0.02);
});

it.each([
  ["a quick canvas", 1],
  ["the mask, where a canvas is slow", 20],
])("starts the color under the line at the line's lower edge, still and on the way: %s", async (_, ms) => {
  let time = 0;
  await tryShade(() => (time += ms));
  const cutAndLine = (): readonly string[][] =>
    ["path.area-cut", "path.line"].map((kind) =>
      [...layer().querySelectorAll(kind)].flatMap((path) => {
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
  if (ms === 20) {
    expect(movingCut).toEqual(movingLine);
    return;
  }
  // On the way the color is on a canvas (plot/moving-shade.ts), so its pixels are read: none in the line, some below it.
  const line = layer().querySelector("path.line") as SVGPathElement;
  const canvas = layer().querySelector(".area-moving canvas") as HTMLCanvasElement;
  const context = canvas.getContext("2d") as CanvasRenderingContext2D;
  const scale = context.getTransform().a;
  const strength = (x: number, y: number): number =>
    context.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data[3] ?? 0;
  const middle = line.getTotalLength() / 2;
  const places = Array.from({ length: 40 }, (_, index) => line.getPointAtLength(middle + index * 2));
  expect(Math.max(...places.map(({ x, y }) => strength(x, y)))).toBeLessThan(8);
  expect(Math.max(...places.map(({ x, y }) => strength(x, y + 4)))).toBeGreaterThan(40);
});

it("gives the value labels their own room once the page has loaded, drawn before its styles were there or not", async () => {
  const room = (): number => Number(host.querySelector("clipPath rect")?.getAttribute("width"));
  draw("All", 0, "month");
  await drawn();
  const own = room();
  render(null, host);
  // Safari can draw the page before its styles are there: every character is wider then.
  const unstyled = document.createElement("style");
  unstyled.textContent = ".chart-value-label { font-size: 30px !important; }";
  document.head.append(unstyled);
  const ready = vi.spyOn(document, "readyState", "get").mockReturnValue("interactive");
  draw("All", 0, "month");
  unstyled.remove();
  ready.mockReturnValue("complete");
  window.dispatchEvent(new Event("load"));
  await drawn();
  expect(room()).toBe(own);
  draw("1M", 240, "day");
  await settle();
  draw("All", 0, "month");
  await settle();
  expect(room()).toBe(own);
});
