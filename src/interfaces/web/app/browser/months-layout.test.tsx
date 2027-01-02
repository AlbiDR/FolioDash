// First, as in the app: it changes how the page is rendered.
import "preact/compat";
import { render } from "preact";
import { afterEach, beforeAll, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { settle } from "../../../../../tests/fixtures/saves/screen";
import { MonthsView } from "../../features/overview/months/months-view";
import { PrivacyProvider } from "../../presentation/privacy/privacy";
import "../../shared/tokens.css";
import "../styles/shell.css";
import "../styles/page-chrome.css";
import "../styles/typography-and-structure.css";
import "../styles/controls-and-charts.css";
import "../styles/tables.css";
import "../styles/forms-and-buttons.css";
import "../../features/overview/styles/summary.css";
import "../../features/overview/styles/first-run-and-months.css";
import "../../shared/ui/control-feedback.css";
import { demoLedger } from "../demo/demo-portfolio";
import { overviewFromLedger } from "../session/overview-from-ledger";
import { WINDOW_WIDTHS } from "../../shared/ui/window/window-widths";

// Where the parts of Month by month stand, with the app's own styles on the sample portfolio.
const host = document.createElement("div");
document.body.append(host);
// Measured in the body font once it has loaded: a swap halfway changes the width of the pinned columns.
beforeAll(async () => {
  await Promise.all([400, 600].map((weight) => document.fonts.load(`${String(weight)} 16px Inter`)));
});
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

async function show(width: number): Promise<void> {
  host.style.width = `${String(width)}px`;
  render(
    <PrivacyProvider hidden={false}>
      <MonthsView model={overviewFromLedger(demoLedger("long"), "recorded")} />
    </PrivacyProvider>,
    host,
  );
  await settle();
}

function boxOf(selector: string): DOMRect {
  const element = host.querySelector(selector);
  if (element === null) throw new Error(`Nothing matches ${selector}.`);
  return element.getBoundingClientRect();
}

it.each([992, 1153])("stands the statement right above the picker, beside the funds, at %i wide", async (width) => {
  await show(width);
  const picker = boxOf(".month-picker");
  const statement = boxOf(".month-summary");
  const funds = boxOf(".month-funds-card");
  const compare = boxOf(".month-matrices");
  expect(statement.left).toBeCloseTo(picker.left, 0);
  expect(statement.width).toBeCloseTo(picker.width, 0);
  expect(picker.top - statement.bottom).toBeCloseTo(16, 0);
  expect(boxOf(".month-actions").top - boxOf(".statement-field select").bottom).toBeCloseTo(12, 0);
  expect(funds.top).toBeCloseTo(statement.top, 0);
  expect(funds.left - picker.right).toBeCloseTo(24, 0);
  // Both columns end level, so no part of the page is left bare beside the longer one.
  expect(picker.bottom).toBeCloseTo(funds.bottom, 0);
  expect(compare.top - funds.bottom).toBeCloseTo(16, 0);
  expect(compare.width).toBeCloseTo(width, 0);
});

const ORDER = ["month-summary", "month-picker", "month-funds-card", "month-matrices"];

it("reads statement, picker, funds, comparison down one column where the page is narrow", async () => {
  await show(390);
  // The document has them in the order they are seen in, for a keyboard and a screen reader.
  const parts = [...(host.querySelector(".months")?.children ?? [])];
  expect(parts.map((part) => ORDER.find((name) => part.classList.contains(name)))).toEqual(ORDER);
  const tops = ORDER.map((part) => boxOf(`.${part}`).top);
  expect(tops).toEqual([...tops].sort((a, b) => a - b));
  expect(boxOf(".month-funds-card").width).toBeCloseTo(390, 0);
});

// Every month is stepped to, a third of them in each part, so a slow machine has the time. All are held against the first.
it.each([0, 1, 2])("never moves the steps: the card above them is as tall on every month (part %i)", async (part) => {
  await show(390);
  const select = host.querySelector(".statement-field select") as HTMLSelectElement;
  const at = new Set<number>();
  for (const [index, option] of [...select.options].entries()) {
    if (index !== 0 && index % 3 !== part) continue;
    select.value = option.value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    await settle();
    at.add(Math.round(boxOf(".month-actions").top - boxOf(".months").top));
  }
  expect(at.size).toBe(1);
});

/** The region of a table, the right edge of its pinned columns, and its statement headings. */
function table(name: string): { region: DOMRect; pinned: number; months: DOMRect[] } {
  const region = host.querySelector(`[aria-label="${name}"]`) as HTMLElement;
  const headings = [...region.querySelectorAll("thead th")];
  const months = headings.slice(2).map((heading) => heading.getBoundingClientRect());
  return {
    region: region.getBoundingClientRect(),
    pinned: (headings[1] as Element).getBoundingClientRect().right,
    months,
  };
}

// 343 and 358 are the card on a 375 and a 390 wide phone; 1153 is the page of a 1440 wide window.
it.each([343, 358, 768, 1153])("shows whole months beside the name and the measure at %i wide", async (width) => {
  await show(width);
  for (const name of ["Portfolio totals by month", "Fund history by month"]) {
    const { region, pinned, months } = table(name);
    expect(host.querySelector(`[aria-label="${name}"] .matrix-measure`)?.getBoundingClientRect().left).toBeCloseTo(
      host.querySelector(`[aria-label="${name}"] .matrix-label`)?.getBoundingClientRect().right ?? 0,
      0,
    );
    const shown = months.filter((month) => month.right > pinned + 1);
    expect(shown.length).toBeGreaterThan(0);
    expect(Math.abs((shown[0] as DOMRect).left - pinned)).toBeLessThanOrEqual(1);
    expect(Math.abs((shown.at(-1) as DOMRect).right - region.right)).toBeLessThanOrEqual(1);
  }
});

it.each([358, 768, 1153])("names every month in full, on one line, at %i wide", async (width) => {
  await show(width);
  const region = host.querySelector('[aria-label="Portfolio totals by month"]') as HTMLElement;
  for (const words of region.querySelectorAll("thead .length-stages > .length-stages-words")) {
    const heading = (words.closest("th") as Element).getBoundingClientRect();
    expect(words.textContent).toMatch(/^[A-Z][a-z]+ \d{4}$/u);
    expect(words.getBoundingClientRect().top - heading.top).toBeLessThan(heading.height / 2);
  }
});

it("shortens every month together, the marked one too, before a heading widens its column", async () => {
  await show(1153);
  const region = host.querySelector('[aria-label="Portfolio totals by month"]') as HTMLElement;
  const stages = [...region.querySelectorAll<HTMLElement>("thead th > .length-stages")];
  const lengths = new Set<string>();
  for (let room = 130; room >= 80; room -= 1) {
    for (const words of stages) words.style.inlineSize = `${String(room)}px`;
    const long = stages.map((words) => {
      const full = words.querySelector(":scope > .length-stages-words") as Element;
      return full.getBoundingClientRect().top - words.getBoundingClientRect().top < 4;
    });
    expect(new Set(long).size, `${String(room)}px`).toBe(1);
    lengths.add(String(long[0]));
  }
  expect([...lengths]).toEqual(["true", "false"]);
});

it("keeps the name and the measure in place while the months scroll", async () => {
  await show(358);
  const region = host.querySelector('[aria-label="Fund history by month"]') as HTMLElement;
  const pinned = [...region.querySelectorAll("tbody :is(.matrix-label, .matrix-measure)")];
  const before = pinned.map((cell) => cell.getBoundingClientRect().left);
  const month = (): number => (region.querySelector("tbody td") as Element).getBoundingClientRect().left;
  const from = month();
  region.dispatchEvent(new Event("wheel"));
  region.scrollLeft -= 200;
  await settle();
  // The scroll comes to rest on a whole month, the one nearest to where it was let go.
  const width = boxOf('[aria-label="Fund history by month"] tbody td').width;
  expect(month() - from).toBeCloseTo(Math.round(200 / width) * width, 0);
  expect(pinned.map((cell) => cell.getBoundingClientRect().left)).toEqual(before);
});

/** Where the first line of text in a cell stands: an empty inline box added to it lies on the baseline. */
function baseline(cell: Element): number {
  const probe = document.createElement("span");
  probe.style.display = "inline-block";
  cell.append(probe);
  const { bottom } = probe.getBoundingClientRect();
  probe.remove();
  return bottom;
}

it.each([358, 1153])(
  "draws a pair as two close lines whose measures and figures share a baseline at %i wide",
  async (width) => {
    await show(width);
    const amount = host.querySelector(".matrix.totals tr.matrix-first:not(.matrix-headline)") as HTMLElement;
    const percent = amount.nextElementSibling as HTMLElement;
    const line = (row: HTMLElement): number[] =>
      [row.querySelector(".matrix-measure"), row.querySelector("td")].map((cell) => baseline(cell as Element));
    const [first, second] = [line(amount), line(percent)] as [number[], number[]];
    expect(first[0]).toBeCloseTo(first[1] as number, 0);
    expect(second[0]).toBeCloseTo(second[1] as number, 0);
    // A line of text is 19.6px high and the two stand 4px apart.
    expect((second[1] as number) - (first[1] as number)).toBeCloseTo(23.6, 0);
    // The pair is as tall as drawn: 72px on a phone, 56px on a wide screen.
    const phone = matchMedia(WINDOW_WIDTHS.phone.upTo).matches;
    expect(percent.getBoundingClientRect().bottom - amount.getBoundingClientRect().top).toBeCloseTo(phone ? 72 : 56, 0);
  },
);

it("keeps only the names on the smallest phone, so one whole figure fits beside them", async () => {
  await show(288);
  const region = host.querySelector('[aria-label="Portfolio totals by month"]') as HTMLElement;
  const newest = [...region.querySelectorAll("thead th")].at(-1) as Element;
  const name = region.querySelector("thead .matrix-label") as Element;
  expect(newest.getBoundingClientRect().left).toBeCloseTo(name.getBoundingClientRect().right, 0);
  expect(newest.getBoundingClientRect().right).toBeCloseTo(region.getBoundingClientRect().right, 0);
  expect(getComputedStyle(region.querySelector(".matrix-measure") as Element).position).toBe("static");
});

it("draws the edge under a pointer around a month table, where the names in place cannot cover it", async () => {
  host.classList.add("shell");
  try {
    await show(1153);
    for (const region of host.querySelectorAll(".table-scroll:has(> .matrix)")) {
      await userEvent.hover(region);
      await expect.poll(() => getComputedStyle(region).boxShadow).toMatch(/0px 0px 0px 1px$/);
      await userEvent.unhover(region);
    }
  } finally {
    host.classList.remove("shell");
  }
});

/** Moves a region a little in every frame, as a hand does, and returns how far anything else moved it meanwhile. */
async function pushedBack(region: Element, step: number): Promise<number> {
  let most = 0;
  let left = region.scrollLeft;
  for (let count = 0; count < 30; count++) {
    most = Math.max(most, Math.abs(region.scrollLeft - left));
    region.scrollLeft += step;
    left = region.scrollLeft;
    await new Promise(requestAnimationFrame);
  }
  return most;
}

it("never pushes back the month table that is being scrolled, and the other one ends where it does", async () => {
  await show(1153);
  const [totals, funds] = host.querySelectorAll(".table-scroll:has(> .matrix)");
  if (totals === undefined || funds === undefined) throw new Error("The two month tables are missing.");
  for (const [moved, other, step] of [
    [totals, funds, -23],
    [funds, totals, -17],
    [totals, funds, 11],
  ] as const) {
    expect(await pushedBack(moved, step)).toBeLessThan(1);
    await expect.poll(() => Math.abs(other.scrollLeft - moved.scrollLeft)).toBeLessThan(1);
    // A hand rests before it takes the other table.
    await new Promise((done) => setTimeout(done, 250));
  }
});
