// The app loads preact/compat, so the chart is tested with it.
import "preact/compat";
import { render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { euros } from "../../../../../../tests/fixtures/ledger-builders";
import { LineChart } from "../../../presentation/charts/line-chart";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { MASK } from "../../../presentation/privacy/privacy-choice";
import { FundLegend } from "../fund-legend";
import type { OverviewFund } from "../model/overview-model";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../presentation/charts/charts.css";
import "../../../presentation/charts/chart-inspection.css";
import "../styles/fund-legend.css";

// The key of "Value of each fund" stands still while the chart is read, and still follows the picked funds and privacy.
const host = document.createElement("div");
host.className = "shell";
host.style.width = "600px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const START = Date.UTC(2026, 0, 1);
const funds: readonly OverviewFund[] = [1234, 5678].map((value, index) => ({
  isin: `XSDEMO${String(index)}`,
  name: `Demo Fund ${String(index)}`,
  fullName: `Demo Fund ${String(index)}`,
  status: "active",
  values: [],
  netInvested: [],
  latest: {
    value: euros(value),
    netInvested: euros(1000),
    totalInvested: euros(1000),
    gain: euros(0),
    closedGain: euros(0),
    openGain: euros(0),
    gainPercent: null,
    monthlyGain: null,
    monthlyGainPercent: null,
    share: null,
  },
}));
const series = funds.map((fund, index) => ({
  id: fund.isin,
  label: fund.name,
  points: [0, 1, 2, 3].map((at) => ({ time: START + at * 30 * 86_400_000, value: 1000 * (index + 1) + at })),
}));
const figures = vi.fn((state: { readonly picked: ReadonlySet<string> }) => (
  <FundLegend funds={funds} picked={state.picked} />
));
const month = (time: number): string => new Date(time).toISOString().slice(0, 7);
const amount = (value: number): string => `${String(value)} EUR`;

/** `axis` writes the values beside the plot. */
function draw(hidden: boolean, axis = amount): Promise<void> {
  return act(() => {
    render(
      <PrivacyProvider hidden={hidden}>
        <LineChart
          id="funds"
          title="Value of each fund"
          description="Synthetic funds"
          series={series}
          inspectionTooltip="line"
          figures={figures}
          formatTime={month}
          formatValue={amount}
          formatAxisValue={axis}
          showInspectionDetails={false}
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
/** Points at the first line, some way along the chart. */
async function pointAt(along: number): Promise<void> {
  const svg = find(".chart-svg");
  const box = svg.getBoundingClientRect();
  await act(() => {
    svg.dispatchEvent(
      new PointerEvent("pointermove", {
        bubbles: true,
        pointerType: "mouse",
        clientX: box.left + box.width * along,
        clientY: box.top + box.height * 0.8,
      }),
    );
  });
}
async function press(name: string): Promise<void> {
  const button = [...host.querySelectorAll("button")].find((entry) => entry.textContent.includes(name));
  if (button === undefined) throw new Error(`No button ${name}`);
  await act(() => {
    button.click();
  });
}
const settled = (): Promise<unknown> =>
  act(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done)))));
const key = (): string => find(".fund-legend").textContent;

it("is not drawn again while the pointer moves over the chart", async () => {
  await draw(false);
  await settled();
  figures.mockClear();
  for (const along of [0.2, 0.4, 0.6]) await pointAt(along);
  expect(find(".chart-plot").getAttribute("data-inspecting")).toBe("true");
  expect(figures).not.toHaveBeenCalled();
});

it("is drawn again when the chart takes another size", async () => {
  await draw(false);
  await settled();
  try {
    figures.mockClear();
    host.style.width = "480px";
    await vi.waitFor(() => {
      expect(figures).toHaveBeenCalled();
    });
  } finally {
    host.style.width = "600px";
  }
});

it("is drawn again when privacy changes, also when the plot keeps its size", async () => {
  // An axis as wide with amounts hidden as with them shown: the plot stays, so only privacy can draw the key again.
  const masked = (): string => MASK;
  await draw(false, masked);
  await settled();
  for (const hidden of [true, false]) {
    figures.mockClear();
    await draw(hidden, masked);
    expect(figures).toHaveBeenCalled();
  }
});

it("hides every amount in the frame privacy is chosen while the chart is pointed at", async () => {
  await draw(false);
  await settled();
  await pointAt(0.4);
  expect(key()).toContain("1˙234");
  await draw(true);
  for (const figure of ["1˙234", "5˙678", "1˙000"]) expect(host.textContent).not.toContain(figure);
  expect(host.textContent).not.toMatch(/\d EUR/u);
  await pointAt(0.6);
  expect(key()).not.toContain("1˙234");
  await draw(false);
  expect(key()).toContain("1˙234");
});

it("steps the funds back that are not picked, also while pointing", async () => {
  await draw(false);
  await settled();
  await pointAt(0.4);
  await press("Compare funds");
  const dimmed = (): boolean[] => [...find(".fund-legend").children].map((row) => row.hasAttribute("data-dim"));
  const boxes = [...host.querySelectorAll<HTMLInputElement>("label.pick input")];
  const toggle = (index: number): Promise<void> =>
    act(() => {
      boxes[index]?.click();
    });
  await toggle(0);
  expect(dimmed()).toEqual([false, true]);
  await toggle(1);
  expect(dimmed()).toEqual([false, false]);
  await toggle(0);
  expect(dimmed()).toEqual([true, false]);
});
