// Another month is one movement: its words and figures come in as the old ones leave, and the room of the rows, the plot
// under them and what stands below the card go to their new height together. The rows used to stand empty for a moment
// and the card jumped by the height of the rows that came or went.
import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import { demoPortfolio } from "../../../app/demo/demo-portfolio";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { dashboardFor } from "../model/dashboard-data";
import { monthChange } from "../model/month-change/month-change";
import { MonthlyChangeCard } from "../monthly-change-card";
import "../../../shared/tokens.css";
import "../../../app/styles/page-chrome.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../presentation/charts/charts.css";
import "../../../presentation/charts/bars.css";
import "../../../presentation/charts/chart-arrival.css";
import "../styles/month-change.css";
import "../styles/references.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

const model = demoPortfolio("typical");
const { bars } = dashboardFor(model, "All");
const rowsOf = (bar: (typeof bars)[number]) =>
  bar.value === null ? 0 : (monthChange(model, bar.key as never)?.rows.length ?? 0);
const counts = bars.map(rowsOf);
/** The month with the most funds and the one with the fewest. */
const many = counts.indexOf(Math.max(...counts));
const few = counts.indexOf(Math.min(...counts.filter((count) => count > 0)));

async function show(hidden = false): Promise<void> {
  render(
    <PrivacyProvider hidden={hidden}>
      <div class="dash analysis-grid">
        <MonthlyChangeCard model={model} range="All" bars={bars} />
        <div class="cell-6" style={{ blockSize: "750px" }} />
        <p class="cell-12 below">Below</p>
      </div>
    </PrivacyProvider>,
    host,
  );
  await document.fonts.ready;
}

const part = (selector: string) => host.querySelector(selector) as HTMLElement;
const live = () => [...host.querySelectorAll<HTMLElement>(".month-fund-list > li:not(.step-copy)")];
const left = () => [...host.querySelectorAll<HTMLElement>(".month-fund-list > li.step-copy")];
const moving = () => part(".monthly-card").getAnimations({ subtree: true });
/** Holds every movement at one share of its way and lets the plot answer, so any machine measures the same frame. */
async function holdAt(share: number): Promise<void> {
  for (const animation of moving()) {
    animation.pause();
    animation.currentTime = share * Number(animation.effect?.getComputedTiming().duration);
  }
  await painted();
}
const painted = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        resolve();
      });
    });
  });
async function rest(): Promise<void> {
  await vi.waitFor(() => {
    for (const animation of moving()) animation.finish();
    expect(moving()).toHaveLength(0);
    expect(left()).toHaveLength(0);
  });
  await painted();
  await painted();
}
async function choose(month: number): Promise<void> {
  const slider = part("input[type='range']") as HTMLInputElement;
  slider.value = String(month);
  slider.dispatchEvent(new Event("input", { bubbles: true }));
  slider.dispatchEvent(new Event("change", { bubbles: true }));
  await vi.waitFor(() => {
    expect(part(".month-change-label").textContent).toBe(monthChange(model, bars[month]?.key as never)?.label);
  });
}
const below = () => part(".below").getBoundingClientRect().top - host.getBoundingClientRect().top;
const opacity = (row: HTMLElement) => Number(getComputedStyle(row).opacity);

it("takes the old rows out as the new ones come in, on one clock, and never stands empty", async () => {
  host.style.width = "390px";
  await show();
  await rest();
  await choose(many);
  await rest();
  const before = live().map((row) => row.textContent);
  await choose(few);
  await holdAt(0);
  expect(live()).toHaveLength(counts[few] ?? 0);
  expect(left()).toHaveLength(before.length);
  expect(left().map(opacity)).toEqual(before.map(() => 1));
  await holdAt(0.9);
  // Every new row is as far as the first: none waits for another.
  expect(live().map(opacity)).toEqual(live().map(() => opacity(live()[0] as HTMLElement)));
  expect(opacity(live()[0] as HTMLElement)).toBeGreaterThan(0.5);
  await rest();
  expect(live().map(opacity)).toEqual(live().map(() => 1));
});

for (const width of [390, 1200])
  it(`moves what is below in one line from the old height to the new one, ${String(width)} wide`, async () => {
    host.style.width = `${String(width)}px`;
    await show();
    await rest();
    for (const [from, to] of [
      [many, few],
      [few, many],
    ] as const) {
      await choose(from);
      await rest();
      const start = below();
      await choose(to);
      const seen: number[] = [];
      for (const share of [0, 0.25, 0.5, 0.75]) {
        await holdAt(share);
        seen.push(below());
      }
      await rest();
      const end = below();
      expect(Math.abs((seen[0] ?? NaN) - start)).toBeLessThan(2.5);
      const [low, high] = [Math.min(start, end) - 2.5, Math.max(start, end) + 2.5];
      for (const place of seen) {
        expect(place).toBeGreaterThan(low);
        expect(place).toBeLessThan(high);
      }
    }
  });

it("leaves no picture of an amount when amounts are hidden midway", async () => {
  host.style.width = "390px";
  await show();
  await rest();
  await choose(few);
  await holdAt(0.2);
  expect(left().length).toBeGreaterThan(0);
  await show(true);
  expect(host.querySelectorAll(".step-copy")).toHaveLength(0);
});
