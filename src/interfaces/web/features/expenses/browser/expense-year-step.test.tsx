// The app loads preact/compat, so the page is tested with it.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeEach, expect, it } from "vitest";
import { date, euros } from "../../../../../../tests/fixtures/ledger-builders";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/page-chrome.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../app/styles/rows.css";
import "../../../presentation/charts/bars.css";
import "../../../shared/ui/motion/layers.css";
import "../../../shared/ui/motion/screens.css";
import { useUnfold } from "../../../shared/ui/use-unfold";
import { ExpensesView } from "../expenses-view";

// Another year, month or filter, one more cost in the save panel, and the ways from one part of the page to another.
const host = document.createElement("div");
host.className = "shell";
document.body.append(host);
beforeEach(() => {
  host.style.cssText = "width: 360px";
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
  window.scrollTo(0, 0);
});

const TODAY = date("2026-11-04");
/** Dinner was paid only in 2026, other costs only in 2025. The third day of 2026 lacks a cost. */
const DAYS = [
  ...["2025-11-04", "2025-11-05"].map((day) => ({
    date: date(day),
    amounts: [euros(2), euros(5), euros(2), null, euros(9)] as const,
    revision: day,
  })),
  ...Array.from({ length: 8 }, (_, index) => `2026-10-${String(12 + index + (index > 4 ? 2 : 0))}`).map(
    (day, index) => ({
      date: date(day),
      amounts: [
        euros(2),
        index === 2 ? null : euros(7 + index),
        euros(2),
        index === 0 ? euros(12) : null,
        null,
      ] as const,
      revision: day,
    }),
  ),
];
function open(hidden = false, today = TODAY): void {
  render(
    <PrivacyProvider hidden={hidden}>
      <ExpensesView
        days={DAYS}
        history={[
          { id: "first", date: TODAY, amounts: [euros(2), euros(3), euros(2), null, null], expectedRevision: null },
          { id: "second", date: TODAY, amounts: [euros(2), euros(4), euros(2), null, null], expectedRevision: "first" },
        ]}
        today={today}
        mode="online"
        ready
        onSave={() => Promise.reject(new Error("The test saves nothing."))}
      />
    </PrivacyProvider>,
    host,
  );
}
const find = (selector: string): HTMLElement => {
  const found = host.querySelector<HTMLElement>(selector);
  if (found === null) throw new Error(`No ${selector}`);
  return found;
};
const drawn = (): Promise<unknown> => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
const rendered = async (): Promise<void> => {
  for (let turn = 0; turn < 4; turn += 1) await Promise.resolve();
};
const copies = (within = ""): HTMLElement[] => [...host.querySelectorAll<HTMLElement>(`${within} .step-copy`)];
function hold(time: number): void {
  for (const animation of document.getAnimations()) {
    animation.pause();
    animation.currentTime = time;
  }
}
const ended = async (): Promise<void> => {
  for (const animation of document.getAnimations()) animation.finish();
  while (host.querySelector("[data-stepping], [data-passing]") !== null) await drawn();
};
const high = (selector: string): number => find(selector).getBoundingClientRect().height;
const widths = (): number[] => [...find(".expense-share").children].map((piece) => piece.getBoundingClientRect().width);
const button = (words: RegExp): HTMLButtonElement => {
  const found = [...host.querySelectorAll("button")].find((one) => words.test(one.ariaLabel ?? one.textContent.trim()));
  if (found === undefined) throw new Error(`No button ${String(words)}`);
  return found;
};
function type(field: number, value: string): void {
  const input = find(`#expense-${String(field)}`);
  if (!(input instanceof HTMLInputElement)) throw new Error("No field");
  input.focus({ preventScroll: true });
  input.value = value;
  input.dispatchEvent(new InputEvent("input", { bubbles: true }));
}

it("a filter takes the old rows out as pictures while the card goes to its new height", async () => {
  open();
  await drawn();
  await drawn();
  find(".expense-record").scrollIntoView();
  const before = high(".expense-record");
  button(/^Needs attention/).click();
  await rendered();
  hold(0);
  expect(find(".expense-record > .expense-record-list").textContent).toContain("14 October 2026");
  expect(find(".expense-record > .expense-record-list").textContent).not.toContain("21 October 2026");
  expect(high(".expense-record")).toBeCloseTo(before, 0);
  // Five rows and the way to all of them leave; the row that stays keeps its height, so only its words change. No picture
  // holds the panel behind that way.
  expect(copies(".expense-record").filter((copy) => copy.matches("li"))).toHaveLength(5);
  expect(copies(".expense-record").some((copy) => copy.matches(".card-dialog"))).toBe(true);
  expect(host.querySelector(".step-copy dialog")).toBeNull();
  await ended();
  expect(copies()).toEqual([]);
  expect(high(".expense-record")).toBeLessThan(before);
});

it("a shorter list never pulls the page up before the card has moved", async () => {
  open();
  await drawn();
  await drawn();
  window.scrollTo(0, document.documentElement.scrollHeight);
  const { scrollY } = window;
  expect(scrollY).toBeGreaterThan(0);
  button(/^Needs attention/).click();
  await rendered();
  hold(0);
  expect(window.scrollY).toBeCloseTo(scrollY, 0);
  await ended();
});

it("another year moves its figures, leaves the names and the rows' own places, and is exact at once", async () => {
  open();
  await drawn();
  const old = widths();
  button(/^2025/).click();
  await rendered();
  hold(0);
  expect(find("#expense-year-heading").textContent).toBe("Year 2025");
  expect(find(".expense-annual .hero-value").textContent).toContain("36");
  expect(find(".hero-value").getAnimations()).toHaveLength(1);
  expect(find(".expense-metric .card-label").getAnimations()).toEqual([]);
  expect(copies(".expense-year-section").length).toBeGreaterThan(5);
  expect(copies(".expense-record").some((copy) => copy.matches(".day-row-date"))).toBe(true);
  // The bar starts from the shares it had, and a category without costs in a year ends with no width.
  widths().forEach((width, index) => {
    expect(width).toBeCloseTo(old[index] ?? Number.NaN, 0);
  });
  expect(old[4]).toBe(0);
  await ended();
  expect(widths()[3]).toBe(0);
  expect(widths()[4]).toBeGreaterThan(50);
  expect(copies()).toEqual([]);
});

it("hiding the amounts midway takes away the pictures of the year in the same task", async () => {
  open();
  button(/^2025/).click();
  await rendered();
  expect(copies().length).toBeGreaterThan(0);
  open(true);
  await rendered();
  expect(copies()).toEqual([]);
  expect(find(".expense-share").children).toHaveLength(1);
});

it("the words of the save panel go with one more cost, and its total and the typed field stand still", async () => {
  open();
  type(0, "2");
  await rendered();
  await ended();
  type(1, "7");
  await rendered();
  await ended();
  expect(find(".expense-entry-completeness").textContent).toContain("1 daily cost needs review");
  type(2, "3");
  await rendered();
  hold(0);
  const left = copies(".expense-save-dock").find((copy) => copy.matches(".expense-state"));
  expect(left === undefined ? 0 : Number(getComputedStyle(left).opacity)).toBe(1);
  expect(left?.querySelectorAll("step-ink")).toHaveLength(1);
  expect(find(".expense-day-total .expense-total").textContent).toContain("12");
  expect(find(".expense-day-total .expense-total").getAnimations()).toEqual([]);
  expect(find("#expense-2").getAnimations()).toEqual([]);
  await ended();
  // Another digit changes no state, so nothing moves.
  type(2, "35");
  await rendered();
  expect(copies(".expense-save-dock")).toEqual([]);
});

it("a question about unsaved changes comes into view and takes the focus", async () => {
  open();
  type(0, "2");
  await rendered();
  await ended();
  // The end of the form stands at the lower edge of the window, so the question opens under it.
  host.style.paddingTop = `${String(window.innerHeight)}px`;
  window.scrollTo(0, find(".expense-entry").getBoundingClientRect().bottom - window.innerHeight);
  button(/^Previous day/).click();
  await expect.poll(() => document.activeElement?.textContent).toBe("Your changes are still here");
  await expect.poll(() => find(".expense-review").getBoundingClientRect().bottom).toBeLessThan(window.innerHeight);
});

it("the way to the record is a glide, not a cut", async () => {
  open();
  await drawn();
  window.scrollTo(0, 0);
  find(".expense-recorded-days").click();
  const goal = find("#expense-record").getBoundingClientRect().top;
  expect(goal).toBeGreaterThan(window.innerHeight / 2);
  await expect.poll(() => find("#expense-record").getBoundingClientRect().top).toBeLessThan(goal / 2);
});

it("a day of the record brings its card back in a glide, also while its form opens above", async () => {
  // A Sunday has no form.
  open(false, date("2026-11-08"));
  await drawn();
  window.scrollTo(0, document.documentElement.scrollHeight);
  const goal = find(".expense-entry").getBoundingClientRect().top;
  find(".expense-record-list button").click();
  await rendered();
  expect(find(".expense-entry").getBoundingClientRect().top).toBeLessThan(goal / 2);
  await expect.poll(() => find(".expense-entry").getBoundingClientRect().top, { timeout: 4000 }).toBeGreaterThan(-1);
  expect(find(".expense-date").textContent).toContain("21 October 2026");
});

function Unfolding(): null {
  useUnfold();
  return null;
}
it("nothing above a row that opens moves with it", async () => {
  // The page stands in a grid in the app, and only there did Safari's engine share the height out.
  host.style.display = "grid";
  const listener = document.createElement("div");
  render(<Unfolding />, listener);
  open();
  await drawn();
  await drawn();
  const row = find("details.expense-previous");
  const places = (): number[] => [
    find(".expense-entry").getBoundingClientRect().top,
    find(".expense-week").getBoundingClientRect().height,
  ];
  const before = places();
  row.querySelector("summary")?.click();
  while (row.getAnimations().length > 0) {
    // Read after the paint, as a person sees it.
    await drawn();
    places().forEach((place, index) => {
      expect(place).toBeCloseTo(before[index] ?? Number.NaN, 0);
    });
  }
  render(null, listener);
});
