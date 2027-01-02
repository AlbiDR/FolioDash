// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import { ISIN, oneMonth, statementOf } from "../../../../../../../tests/fixtures/saves/outcomes";
import { command, date } from "../../../../../../../tests/fixtures/ledger-builders";
import { applyImport } from "../../../../../../core/statements/import-plan";
import { overviewFromLedger } from "../../../../app/session/overview-from-ledger";
import { PrivacyProvider } from "../../../../presentation/privacy/privacy";
import { AddressedReport } from "../../../../../../../tests/fixtures/saves/report-page";
import "../../../../shared/tokens.css";
import "../../../../app/styles/controls-and-charts.css";
import "../../../../app/styles/tables.css";
import "../../styles/summary.css";
import "../../styles/report.css";
import "../../../../shared/ui/motion/layers.css";
import "../../../../shared/ui/motion/screens.css";
import "../../../../shared/ui/motion/state-content.css";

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
      <AddressedReport model={MODEL} />
    </PrivacyProvider>,
    host,
  );
};
const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
/** Steps to the month before: the address is replaced, and the page follows it. */
const stepBack = async (): Promise<void> => {
  await new Promise((done) => setTimeout(done));
  const followed = new Promise((done) => {
    addEventListener("hashchange", done, { once: true });
  });
  find(".month-step.previous").click();
  await followed;
  await Promise.resolve();
};
const shift = (element: Element): number => Number.parseFloat(getComputedStyle(element).translate) || 0;
const copies = (): number => host.querySelectorAll(".step-copy").length;
const drawn = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));

const MOVED = [
  ".month-steps li:nth-child(2) .month-step-word",
  ".month-summary .value-card-context",
  ".month-summary .hero-value",
  ".month-summary .value-ledger-gain .value-ledger-amount",
  ".report-change .report-answer .month-change-amount",
  ".report-causes li:last-child .list-row-figure",
  ".holdings-list .holding-value",
  ".month-funds-card .card-title",
];

it("an earlier month comes from the left in every card on one clock, exact in the frame of the press", async () => {
  open();
  await stepBack();
  expect(find(".month-steps [aria-current]").textContent).toBe("January 2026, to the top");
  expect(find(".month-summary .hero-value").textContent).toBe("1˙000,00€");
  expect(find(".holding-value").textContent).toBe("Value 1˙000,00€");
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
  expect(clocks.size).toBe(1);
  while (copies() > 0) await drawn();
  expect(shift(find(".month-summary .hero-value"))).toBe(0);
});

it("hiding the amounts midway leaves no picture of one", async () => {
  open();
  await stepBack();
  expect(copies()).toBeGreaterThan(0);
  open(true);
  await Promise.resolve();
  expect(copies()).toBe(0);
  expect(find(".month-summary .hero-value").textContent).not.toMatch(/[0-9]/);
});
