// The app loads preact/compat, so the chart is tested with it.
import "preact/compat";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { LineChart } from "../line-chart";
import type { ChartSeries } from "../line-chart-geometry";
import { PrivacyProvider } from "../../privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../charts.css";
import "../chart-inspection.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import "../../../shared/ui/motion/state-charts.css";

const host = document.createElement("div");
host.className = "shell";
host.style.width = "600px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const DAY = 86_400_000;
const START = Date.UTC(2026, 0, 1);
const lineOf = (values: readonly (number | null)[]): ChartSeries[] => [
  { id: "value", label: "Fund value", points: values.map((value, at) => ({ time: START + at * 30 * DAY, value })) },
];
const FILLED = lineOf([90, 92, 94, 96]);
const NOTHING = lineOf([null, null]);
const RANGES = [
  { id: "1Y", label: "1 year", short: "1Y" },
  { id: "All", label: "All", short: "All" },
];
const euros = (value: number): string => `${String(value)} EUR`;
const month = (time: number): string => new Date(time).toISOString().slice(0, 7);

async function draw(period: "All" | "1Y", hidden = false): Promise<void> {
  await act(() => {
    render(
      <PrivacyProvider hidden={hidden}>
        <LineChart
          id="t"
          title="Performance"
          description="Synthetic values of a sold fund"
          series={period === "All" ? FILLED : NOTHING}
          updateKey={period}
          range={{ value: period, options: RANGES, onChange: () => undefined }}
          inspectionTooltip
          formatTime={month}
          formatValue={euros}
          emptyMessage="Nothing to plot"
        />
      </PrivacyProvider>,
      host,
    );
  });
}
const find = (selector: string): Element => {
  const found = host.querySelector(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const point = async (type: "pointermove" | "pointerleave"): Promise<void> => {
  const svg = find(".chart-svg");
  const box = svg.getBoundingClientRect();
  await act(() => {
    svg.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        pointerType: "mouse",
        clientX: box.left + box.width * 0.4,
        clientY: box.top + box.height / 2,
      }),
    );
  });
};
/** Whether an element's opacity is on its way, through the box that carries it. */
const fades = (element: Element | null): boolean =>
  element?.getAnimations().some((animation) => (animation as CSSTransition).transitionProperty === "opacity") === true;
const PARTS = [".chart-inspection-tooltip", ".date-pill", ".chart-crosshair", ".chart-inspection-dots"];
const holders = (): (Element | null)[] =>
  PARTS.map((part) => host.querySelector(part)?.closest(".chart-reading") ?? null);

it("fades the values card, the date pill, the crosshair and the dots in and out together", async () => {
  await draw("All");
  await point("pointermove");
  expect(find(".chart-inspection-tooltip").textContent).toContain("92 EUR");
  expect(holders().map(fades)).toEqual([true, true, true, true]);
  await point("pointerleave");
  // What was read stays as it was while it goes, and is then gone.
  expect(find(".chart-inspection-tooltip").textContent).toContain("92 EUR");
  expect(holders().map((holder) => holder?.classList.contains("leaving"))).toEqual([true, true, true, true]);
  await vi.waitFor(() => {
    expect(holders()).toEqual([null, null, null, null]);
  });
});

it("keeps the same parts when a reading comes back while it goes", async () => {
  await draw("All");
  await point("pointermove");
  const before = holders();
  await point("pointerleave");
  await point("pointermove");
  expect(holders()).toEqual(before);
  expect(holders().some((holder) => holder?.classList.contains("leaving"))).toBe(false);
});

it("drops what was read at once when the amounts are hidden while it goes", async () => {
  await draw("All");
  await point("pointermove");
  await point("pointerleave");
  await draw("All", true);
  expect(host.querySelector(".chart-inspection-tooltip")).toBeNull();
});

it("keeps its height and its controls in a period with nothing to plot, and fades the note in over the line", async () => {
  await draw("All");
  const height = find("figure").getBoundingClientRect().height;
  await draw("1Y");
  expect(find("figure").getBoundingClientRect().height).toBeCloseTo(height, 0);
  expect(host.querySelectorAll(".range-selector button")).toHaveLength(RANGES.length);
  const note = find(".chart-plot-note");
  expect(note.textContent).toBe("Nothing to plot");
  expect(fades(note)).toBe(true);
  // The line goes out as it was, and nothing of it is told as a figure of this period.
  expect(fades(find(".chart-lines"))).toBe(true);
  expect(find(".chart-readout-value").textContent).toBe("-");
  expect(find("input[type=range]").getAttribute("aria-valuetext")).not.toContain("EUR");
  await vi.waitFor(() => {
    expect(getComputedStyle(find(".chart-lines")).opacity).toBe("0");
  });
  // A field that is disabled is drawn faint; the date slider is never drawn.
  expect(getComputedStyle(find("input[type=range]")).opacity).toBe("0");
  await draw("All");
  expect(fades(find(".chart-lines"))).toBe(true);
  await vi.waitFor(() => {
    expect(host.querySelector(".chart-plot-note")).toBeNull();
    expect(getComputedStyle(find(".chart-lines")).opacity).toBe("1");
  });
});

it("shows only the note when a chart without periods has nothing to plot", async () => {
  await act(() => {
    render(
      <LineChart
        id="t"
        title="Value per share"
        description="Synthetic"
        series={NOTHING}
        formatTime={month}
        formatValue={euros}
        emptyMessage="Nothing to plot"
      />,
      host,
    );
  });
  expect(find(".chart-empty-box").textContent).toBe("Nothing to plot");
  expect(host.querySelector(".chart-svg")).toBeNull();
});
