import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it } from "vitest";
import "../charts/browser/page-draws";
import { TOUCH_HOLD_MS } from "../charts/inspection/use-plot-scrub";
import { straightCurve } from "../charts/browser/straight-curve";
import type { ChartSeries } from "../charts/line-chart-geometry";
import { LineChart } from "../charts/line-chart";
import { PrivacyProvider } from "../privacy/privacy";
import "../../shared/tokens.css";
import "../../app/styles/controls-and-charts.css";
import "../charts/charts.css";
import "../charts/chart-inspection.css";
import "../../shared/ui/motion/state-charts.css";

const host = document.createElement("div");
host.style.width = "360px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const points = (values: readonly (number | null)[]) =>
  values.map((value, index) => ({ time: START + index * 30 * DAY, value }));

/** Synthetic: a held fund with what was put into it, a fund sold on the third date, and one sold on the second. */
const series: ChartSeries[] = [
  {
    id: "held-invested",
    label: "Held fund: net invested",
    muted: true,
    companionOf: "held",
    fundColor: { kind: "held", of: 8, slot: 1 },
    points: points([80, 80, 80, 80, 80]),
  },
  { id: "held", label: "Held fund", fundColor: { kind: "held", of: 8, slot: 1 }, points: points([90, 92, 94, 96, 98]) },
  {
    id: "sold",
    label: "A sold fund with a rather long name",
    fundColor: { kind: "sold", shade: 0 },
    points: points([40, 42, 0, null, null]),
  },
  {
    id: "sold-first",
    label: "Sold first",
    fundColor: { kind: "sold", shade: 1 },
    points: points([20, 0, null, null, null]),
  },
];

/** Every fund's curve, with what was put into it where the chart draws that. */
const curvesOf = (lines: readonly ChartSeries[]) =>
  new Map(
    lines
      .filter(({ muted }) => muted !== true)
      .map((line) => [
        line.id,
        straightCurve(line.points, lines.find(({ companionOf }) => companionOf === line.id)?.points),
      ]),
  );

async function draw(hidden = false, lines = series): Promise<SVGSVGElement> {
  await act(() => {
    render(
      <PrivacyProvider hidden={hidden}>
        {" "}
        <LineChart
          id="t"
          title="Value of each fund"
          description="Synthetic values of three funds"
          series={lines}
          curves={curvesOf(lines)}
          zeroFloor
          inspectionTooltip="line"
          showInspectionDetails={false}
          figures={() => <p>Key</p>}
          formatTime={(time) => new Date(time).toISOString().slice(0, 10)}
          formatValue={(value) => `${String(value)} EUR`}
          emptyMessage="Nothing"
        />
      </PrivacyProvider>,
      host,
    );
  });
  const svg = host.querySelector<SVGSVGElement>(".chart-svg");
  if (svg === null) throw new Error("The chart is missing");
  return svg;
}

/** Points at a line's own recorded point, as a mouse or a finger does. */
async function pointAt(svg: SVGSVGElement, id: string, date: number, type: string, pointerType: string): Promise<void> {
  // A dot stands on the first of the five dates and on the last.
  const dots = [...svg.querySelectorAll(".chart-lines circle")].map((dot) => Number(dot.getAttribute("cx")));
  const [first, last] = [Math.min(...dots), Math.max(...dots)];
  const x = first + ((last - first) * date) / 4;
  const path = svg.querySelector<SVGPathElement>(`path.line[data-curve="${id}"]`);
  const matrix = path?.getScreenCTM();
  if (path == null || matrix == null || !(last > first)) throw new Error("No such line");
  const length = path.getTotalLength();
  const along = Array.from({ length: 400 }, (_, step) => path.getPointAtLength((length * step) / 399));
  const mark = along.reduce((best, point) => (Math.abs(point.x - x) < Math.abs(best.x - x) ? point : best));
  const at = new DOMPoint(mark.x, mark.y).matrixTransform(matrix);
  await act(() => {
    svg.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerType,
        clientX: at.x,
        clientY: at.y,
        button: 0,
        buttons: pointerType === "mouse" ? 0 : 1,
      }),
    );
  });
}

// One that is going away no longer names what is read.
const card = (): HTMLElement | null => host.querySelector(".chart-reading:not(.leaving) .chart-inspection-tooltip");
const rows = (): (string | null)[] => [...(card()?.children ?? [])].map((row) => row.textContent);

it.each([
  ["pointermove", "mouse"],
  ["pointerdown", "touch"],
])("names the one line read by a %s of a %s, a sold fund's as a held fund's", async (type, pointerType) => {
  const svg = await draw();
  expect(card()).toBeNull();
  await pointAt(svg, "held", 1, type, pointerType);
  // A finger reads once it rests there: one that has only landed may be about to scroll.
  const rest = async (): Promise<void> => {
    if (pointerType === "touch") await act(() => new Promise((done) => setTimeout(done, TOUCH_HOLD_MS + 50)));
  };
  await rest();
  expect(rows()).toEqual(["Held fund92 EUR"]);
  await pointAt(svg, "sold", 1, type, pointerType);
  await rest();
  expect(rows()).toEqual(["A sold fund with a rather long name42 EUR"]);
  // One mark, on the line that is named.
  expect(host.querySelectorAll(".chart-inspection-halo")).toHaveLength(1);
  // The whole name can be read on a phone: it wraps and is never cut.
  const name = card()?.querySelector("span");
  if (name == null) throw new Error("The name is missing");
  expect(name.scrollWidth).toBeLessThanOrEqual(name.clientWidth);
  expect(getComputedStyle(name).whiteSpace).toBe("normal");
});

/** Picks a line in Compare funds, or lets a picked one go. */
async function pick(name: string): Promise<HTMLInputElement> {
  if (host.querySelector("dialog[open]") === null) {
    await act(() => {
      host.querySelector<HTMLButtonElement>(".card-dialog > button")?.click();
    });
  }
  const cell = [...host.querySelectorAll("label.pick")].find((label) => label.textContent === name);
  const box = cell?.querySelector("input");
  if (box == null) throw new Error(`${name} cannot be picked`);
  await act(() => {
    box.click();
  });
  return box;
}
const standing = (): (string | undefined)[] =>
  [...host.querySelectorAll<SVGGElement>(".plot-sweep .chart-series[data-series].focused")].map(
    (line) => line.dataset["series"],
  );

it("reads every picked line at once, wherever the plot is pointed at", async () => {
  const svg = await draw();
  await pick("Held fund");
  const sold = await pick("A sold fund with a rather long name");
  expect(standing()).toEqual(["held-invested", "held", "sold"]);
  // Pointing at a line that is not picked still compares the picked ones.
  await pointAt(svg, "sold-first", 1, "pointermove", "mouse");
  expect(rows()).toEqual(["Held fund92 EUR", "A sold fund with a rather long name42 EUR"]);
  expect(card()?.querySelectorAll(".chart-inspection-key line")).toHaveLength(2);
  expect(host.querySelectorAll(".chart-inspection-halo")).toHaveLength(2);
  // A row stays where its line has ended, so the card keeps its size.
  await pointAt(svg, "held", 4, "pointermove", "mouse");
  expect(rows()).toEqual(["Held fund98 EUR", "A sold fund with a rather long name-"]);
  // Letting one go leaves the other, read alone again.
  await act(() => {
    sold.click();
  });
  expect(standing()).toEqual(["held-invested", "held"]);
  await pointAt(svg, "held", 1, "pointermove", "mouse");
  expect(rows()).toEqual(["Held fund92 EUR"]);
});

it("keeps a card of ten picked lines clear of the date under it", async () => {
  const many = Array.from({ length: 10 }, (_, index) => ({
    id: `fund-${String(index)}`,
    label: `Fund ${String(index)}`,
    points: points([90, 92, 94, 96, 98].map((value) => value - index)),
  }));
  const svg = await draw(false, many);
  for (const { label } of many) await pick(label);
  await pointAt(svg, "fund-0", 2, "pointermove", "mouse");
  expect(rows()).toHaveLength(10);
  const date = host.querySelector(".chart-reading:not(.leaving) .date-pill");
  if (date === null) throw new Error("The date is missing");
  await expect
    .poll(() => (card()?.getBoundingClientRect().bottom ?? Infinity) - date.getBoundingClientRect().top)
    .toBeLessThanOrEqual(0);
});

it("lets every picked line go with the reset", async () => {
  await draw();
  await pick("Held fund");
  await pick("Sold first");
  await act(() => {
    host.querySelector<HTMLButtonElement>("[aria-label='Reset chart inspection']")?.click();
  });
  expect(standing()).toEqual([]);
  expect(host.querySelectorAll(".plot-sweep .unfocused, label.pick input:checked")).toHaveLength(0);
});

const ticks = (): number[] =>
  [...host.querySelectorAll<SVGGElement>(".chart-value-axis:not([aria-hidden]) [data-tick]")].map((tick) =>
    Number(tick.dataset["tick"]),
  );
const line = (id: string): SVGGElement => {
  const found = [...host.querySelectorAll<SVGGElement>(`[data-series="${id}"]`)].at(-1);
  if (found === undefined) throw new Error("The line is missing");
  return found;
};

it("fits the axis to the picked lines, shows them alone, and goes back to all of them", async () => {
  await draw();
  const whole = ticks();
  expect(whole[0]).toBe(0);
  await pick("Held fund");
  // From the money put in (80) to the highest value (98), as on the fund's own page.
  await expect.poll(() => ticks()[0]).toBeGreaterThanOrEqual(75);
  expect(ticks().at(-1)).toBeLessThanOrEqual(100);
  await expect.poll(() => getComputedStyle(line("sold")).opacity).toBe("0");
  expect(getComputedStyle(line("held-invested")).opacity).toBe("1");
  // Another fund widens it, down to the zero it was sold to.
  await pick("A sold fund with a rather long name");
  await expect.poll(() => ticks()[0]).toBe(0);
  await expect.poll(() => getComputedStyle(line("sold")).opacity).toBe("1");
  expect(host.querySelector<HTMLInputElement>("input[type='range']")?.getAttribute("aria-valuetext")).not.toContain(
    "Sold first",
  );
  await act(() => {
    host.querySelector<HTMLButtonElement>("[aria-label='Reset chart inspection']")?.click();
  });
  await expect.poll(ticks).toEqual(whole);
  await expect.poll(() => getComputedStyle(line("sold-first")).opacity).toBe("1");
});

it("moves to the picked lines' scale as one glide, with no step at its start or its end", async () => {
  await draw();
  const moving = (): boolean => host.querySelector(".chart-lines[clip-path]") !== null;
  const box = await pick("A sold fund with a rather long name");
  await act(() => {
    box.click();
  });
  await expect.poll(moving).toBe(false);
  const height = (): number => line("held").querySelector("path.line")?.getBoundingClientRect().top ?? NaN;
  const before = height();
  await pick("Held fund");
  const seen = [before];
  while (moving()) {
    seen.push(height());
    await new Promise((done) => requestAnimationFrame(done));
  }
  seen.push(height());
  const way = Math.abs((seen.at(-1) ?? 0) - before);
  expect(seen.length).toBeGreaterThan(4);
  expect(Math.abs((seen[1] ?? NaN) - before)).toBeLessThan(2);
  expect(Math.abs((seen.at(-1) ?? NaN) - (seen.at(-2) ?? NaN))).toBeLessThan(Math.max(2, way * 0.05));
});

it("hides the values of compared lines while amounts are hidden", async () => {
  const svg = await draw(true);
  await pick("Held fund");
  await pick("Sold first");
  await pointAt(svg, "held", 0, "pointermove", "mouse");
  expect(rows()).toHaveLength(2);
  expect(card()?.textContent).not.toMatch(/[0-9]/);
});

it("names the line and hides its value while amounts are hidden", async () => {
  const svg = await draw(true);
  await pointAt(svg, "sold", 0, "pointermove", "mouse");
  expect(card()?.textContent).toContain("A sold fund with a rather long name");
  expect(card()?.textContent).not.toMatch(/[0-9]/);
});

it("names the picked line while the keyboard explores the dates", async () => {
  await draw();
  const slider = host.querySelector<HTMLInputElement>("input[type='range']");
  if (slider === null) throw new Error("The date slider is missing");
  const goTo = async (index: number): Promise<void> => {
    await act(() => {
      slider.value = String(index);
      slider.dispatchEvent(new InputEvent("input", { bubbles: true }));
    });
  };
  await goTo(1);
  // Every line's name is spoken; no card guesses which of them is meant.
  expect(slider.getAttribute("aria-valuetext")).toContain("Sold first: 0 EUR");
  expect(card()).toBeNull();
  const box = await pick("Sold first");
  // Escape is the panel's own while it is open: it closes it, and the line stays picked.
  const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
  await act(() => {
    box.dispatchEvent(escape);
  });
  expect(escape.defaultPrevented).toBe(false);
  expect(rows()).toEqual(["Sold first0 EUR"]);
  // It had ended by the last date, so nothing is named there.
  await goTo(4);
  expect(card()).toBeNull();
});

it("spreads the grays between their two tokens", async () => {
  await draw();
  const stroke = (id: string): string => {
    const line = host.querySelector(`[data-series="${id}"]`);
    if (line === null) throw new Error("The line is missing");
    const probe = document.createElement("span");
    probe.style.color = getComputedStyle(line).getPropertyValue("--series-color");
    host.append(probe);
    return getComputedStyle(probe).color;
  };
  const colors = new Set(["held", "sold", "sold-first"].map(stroke));
  expect(colors.size).toBe(3);
});
