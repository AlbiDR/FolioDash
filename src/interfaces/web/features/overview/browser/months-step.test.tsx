// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { ISIN, oneMonth, statementOf } from "../../../../../../tests/fixtures/saves/outcomes";
import { command, date } from "../../../../../../tests/fixtures/ledger-builders";
import { applyImport } from "../../../../../core/statements/import-plan";
import { overviewFromLedger } from "../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { MonthsView } from "../months/months-view";
import "../../../shared/tokens.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../app/styles/tables.css";
import "../styles/summary.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import "../../../shared/ui/motion/state-content.css";

// Another month is a step: what it changes comes in beside its place in all three cards, and a picture of the old goes out.
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

function twoMonths() {
  const second = applyImport(oneMonth(), statementOf(1200), date("2026-02-28"), [command(ISIN, "Keep")], "synthetic-2");
  if (!second.ok) throw new Error("The synthetic second month was refused.");
  return overviewFromLedger(second.state, "recorded");
}
const MODEL = twoMonths();
const open = (hidden = false): void => {
  render(
    <PrivacyProvider hidden={hidden}>
      <MonthsView model={MODEL} />
    </PrivacyProvider>,
    host,
  );
};
const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const press = async (name: string): Promise<void> => {
  [...host.querySelectorAll("button")].find((button) => button.textContent === name)?.click();
  await Promise.resolve();
};
const shift = (element: Element): number => Number.parseFloat(getComputedStyle(element).translate) || 0;
const copies = (): number => host.querySelectorAll(".step-copy").length;
const drawn = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

const MOVED = [
  ".statement-position",
  ".month-summary .value-card-context",
  ".month-summary .hero-value",
  ".month-summary .value-ledger-gain .value-ledger-amount",
  ".holding-headline",
];

it("an earlier month comes from the left in every card on one clock, exact in the frame of the press", async () => {
  open();
  await press("Previous");
  expect(find(".statement-position").textContent).toBe("Month 1 of 2");
  expect(find(".month-summary .hero-value").textContent).toBe("1.000,00€");
  expect(find(".holding-value").textContent).toBe("Value 1.000,00€");
  const clocks = new Set<unknown>();
  for (const selector of MOVED) {
    const [animation] = find(selector).getAnimations();
    if (animation === undefined) throw new Error(`${selector} does not move`);
    clocks.add(JSON.stringify([animation.effect?.getTiming().duration, animation.effect?.getTiming().easing]));
    animation.pause();
    animation.currentTime = 0;
    expect(shift(find(selector))).toBeLessThan(0);
    animation.play();
  }
  expect(copies()).toBeGreaterThanOrEqual(MOVED.length);
  // What says the same in both months stands still.
  expect(find(".month-summary .value-ledger-invested .value-ledger-amount").getAnimations()).toHaveLength(0);
  // The tint of the chosen column goes with them.
  await expect.poll(() => host.querySelector(".matrix-selection")?.getAnimations().length).toBe(1);
  const tint = find(".matrix-selection").getAnimations()[0]?.effect?.getTiming();
  clocks.add(JSON.stringify([tint?.duration, tint?.easing]));
  expect(clocks.size).toBe(1);
  while (copies() > 0) await drawn();
  expect(shift(find(".month-summary .hero-value"))).toBe(0);
});

it("hiding the amounts midway leaves no picture of one", async () => {
  open();
  await press("Previous");
  expect(copies()).toBeGreaterThan(0);
  open(true);
  await Promise.resolve();
  expect(copies()).toBe(0);
  expect(find(".month-summary .hero-value").textContent).not.toMatch(/[0-9]/);
});
