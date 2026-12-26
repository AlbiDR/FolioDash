// The labels of a value axis hide and show with the movement of every other amount, and the plot beside them stands still.
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { type Bar, MonthlyBars } from "../monthly-bars";
import { PrivacyProvider } from "../../privacy/privacy";
import { MASK } from "../../privacy/privacy-choice";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../../privacy/veil/veil.css";
import "../charts.css";
import "../bars.css";

const host = document.createElement("div");
// Narrower than the test window: a label nobody can see simply changes.
host.style.width = "360px";
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const history: Bar[] = Array.from({ length: 24 }, (_, month) => ({
  key: `m${String(month)}`,
  label: `Month ${String(month)}`,
  value: 12_345 * Math.sin(month + 1),
  month: 2024 * 12 + month,
}));

function draw(hidden: boolean, months = 24): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <MonthlyBars
        id="axis"
        title="Change in gain"
        description="Synthetic change in gain by month"
        bars={history.slice(-months)}
        updateKey={String(months)}
        formatValue={(value) => value.toFixed(0)}
        formatAxisValue={(value) => `${value > 0 ? "+" : ""}${String(value / 1000).replace(".", ",")}k`}
      />
    </PrivacyProvider>,
    host,
  );
}
const labels = () => [...host.querySelectorAll(".chart-value-label")].map((label) => label.textContent);
const standing = () => host.querySelectorAll(".axis-veil > div");
const drawn = () =>
  [...host.querySelectorAll<HTMLElement>(".axis-veil [data-c]")].map((ink) => ink.dataset["c"]).join(" ");
const plot = () =>
  [...host.querySelectorAll(".chart-rule, .bar")].map((mark) => mark.getAttribute("x2") ?? mark.getAttribute("d"));
const restOfTask = async () => {
  await Promise.resolve();
  await Promise.resolve();
};
const ended = () =>
  vi.waitFor(
    () => {
      expect(standing()).toHaveLength(0);
      expect(host.querySelector("[data-veiled]")).toBeNull();
    },
    { timeout: 3000 },
  );
async function settled(hidden: boolean): Promise<void> {
  draw(hidden);
  await document.fonts.ready;
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".bar").length).toBeGreaterThan(0);
  });
}

it("presses the labels into their dots, which they say at once, and brings them back", async () => {
  await settled(false);
  const figures = labels();
  draw(true);
  expect(standing()).toHaveLength(figures.length);
  expect(drawn()).not.toMatch(/[1-9]/);
  await ended();
  draw(false);
  expect(labels()).toEqual(figures);
  await restOfTask();
  expect(standing()).toHaveLength(figures.length);
  await ended();
});

it("moves no line and no bar when amounts are hidden or shown", async () => {
  await settled(false);
  const shown = plot();
  draw(true);
  expect(plot()).toEqual(shown);
  await ended();
  expect(plot()).toEqual(shown);
  draw(false);
  await ended();
  expect(plot()).toEqual(shown);
});

it("turns round midway with the same stand-ins, and leaves nothing behind", async () => {
  await settled(true);
  draw(false);
  await restOfTask();
  const first = [...standing()];
  expect(first.length).toBeGreaterThan(0);
  draw(true);
  await restOfTask();
  expect([...standing()]).toEqual(first);
  expect(drawn()).not.toMatch(/[1-9]/);
  await ended();
  expect(new Set(labels())).toEqual(new Set([MASK]));
});

it("ends at once when the chart goes away", async () => {
  await settled(false);
  draw(true);
  await restOfTask();
  render(null, host);
  expect(host.childElementCount).toBe(0);
});
