import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import type { Corrections } from "../../../presentation/statement-fix/corrections";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { FundView } from "../fund-view";
import type { OverviewFund, OverviewModel } from "../model/overview-model";
// In the app's order (app/main.tsx): two rules of one strength are settled by which comes last.
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../app/styles/tables.css";
import "../styles/fund.css";
import "../styles/statement-history.css";
import "../../../shared/ui/motion/statement-history.css";
import "../styles/holdings-rows.css";

// The newest statements of a year are two tables, side by side where the card has room and one list where it has not.
// As one list they once had column widths of their own, so the Value column jumped after the sixth row.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const cents = (value: number) => value as EuroCents;
const dates = Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, "0")}-15` as IsoDate);
/** A frame or two, for the width of the lists to be read and acted on. */
const settled = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
const [short, long] = [950, 1_234_567_890];

function show(
  width: number,
  amounts: readonly number[],
  hidden = false,
  days: readonly IsoDate[] = dates,
  changeable = false,
  moneyIn = 0,
): readonly HTMLTableElement[] {
  const values = days.map((_, index) => cents(amounts[index % amounts.length] ?? 0));
  const latest = {
    value: cents(950),
    netInvested: cents(950),
    totalInvested: cents(950),
    gain: cents(0),
    closedGain: cents(0),
    openGain: cents(0),
  };
  const fund: OverviewFund = {
    isin: "XSDEMOEQ0008",
    name: "Global Equity",
    fullName: "Demo Global Equity Fund A Acc EUR",
    status: "active",
    values,
    netInvested: values,
    latest: { ...latest, gainPercent: 0, monthlyGain: null, monthlyGainPercent: null, share: 1 },
  };
  const model = { dates: days, labels: new Map(), months: [], funds: [fund] } as unknown as OverviewModel;
  const holding = { units: null, value: cents(950), moneyIn: cents(moneyIn), moneyOut: cents(0) };
  const snapshots = days.map((date) => ({ date, holdings: { [fund.isin]: holding } }));
  const corrections = changeable
    ? ({ ledger: { snapshots }, workbookId: "test", takenBack: null } as unknown as Corrections)
    : undefined;
  host.style.width = `${String(width)}px`;
  render(
    <PrivacyProvider hidden={hidden}>
      <FundView model={model} isin={fund.isin} range="All" onRangeChange={() => undefined} corrections={corrections} />
    </PrivacyProvider>,
    host,
  );
  return [...host.querySelectorAll<HTMLTableElement>(".statement-columns table")];
}

const rows = (table: HTMLTableElement) => [...(table.tBodies[0]?.rows ?? [])];
/** Where each column of a table's rows starts and ends. */
const edges = (table: HTMLTableElement) =>
  rows(table).map((row) =>
    [...row.cells].flatMap((cell) => {
      const { left, right } = cell.getBoundingClientRect();
      return [Math.round(left), Math.round(right)];
    }),
  );

it.each([
  ["short amounts at 360", 360, [short], false],
  ["short amounts at 390", 390, [short], false],
  ["long amounts at 390", 390, [long], false],
  ["short and long amounts at 390", 390, [short, long, long], false],
  ["hidden amounts at 390", 390, [short, long], true],
] as const)("reads as one list on a phone: %s", async (_, screen, amounts, hidden) => {
  // What the card leaves its content on a screen this wide.
  const [first, second] = show(screen - 64, amounts, hidden) as [HTMLTableElement, HTMLTableElement];
  await settled();
  expect([rows(first).length, rows(second).length]).toEqual([6, 6]);
  const columns = [...edges(first), ...edges(second)];
  for (const row of columns) expect(row).toEqual(columns[0]);
  const gap =
    (rows(second)[0]?.getBoundingClientRect().top ?? 0) - (rows(first)[5]?.getBoundingClientRect().bottom ?? 0);
  expect(Math.abs(gap)).toBeLessThan(1);
  // The second half keeps its column names in its table, without showing them twice.
  expect([...(second.tHead?.rows[0]?.cells ?? [])].map((cell) => cell.textContent)).toEqual([
    "Statement",
    "Value",
    "Net invested",
  ]);
  expect(second.tHead?.getBoundingClientRect().height).toBeLessThan(1);
});

it("sets the halves side by side where there is room, each with its heading", async () => {
  const [first, second] = show(960, [short]) as [HTMLTableElement, HTMLTableElement];
  await settled();
  const [left, right] = [first.getBoundingClientRect(), second.getBoundingClientRect()];
  expect(right.top).toBe(left.top);
  expect(right.left).toBeGreaterThan(left.right);
  expect(second.tHead?.getBoundingClientRect().height).toBe(first.tHead?.getBoundingClientRect().height);
  expect(second.tHead?.getBoundingClientRect().height).toBeGreaterThan(15);
});

/** How much of the card's width each list takes. */
const shares = (): number[] => {
  const box = host.querySelector(".statement-columns")?.getBoundingClientRect().width ?? 0;
  return [...host.querySelectorAll(".statement-list")].map((list) =>
    Math.round((100 * list.getBoundingClientRect().width) / box),
  );
};

async function choose(year: string): Promise<void> {
  const select = host.querySelector(".history-year select") as HTMLSelectElement;
  select.value = year;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  await settled();
}

it.each([
  ["wide", 960, false],
  ["a phone", 326, false],
  ["wide, while picking", 960, true],
  ["a phone, while picking", 326, true],
] as const)("gives a year's only list the whole width: %s", async (_, width, picking) => {
  const days = ["2025-12-15" as IsoDate, ...dates];
  show(width, [short], false, days, picking);
  if (picking) (host.querySelector(".fix-start") as HTMLButtonElement).click();
  await settled();
  const long = width > 800 ? [49, 49] : [100, 100];
  expect(shares()).toEqual(long);
  await choose("2025");
  expect(shares()).toEqual([100]);
  // Alone, the list keeps the rounded corners of its last row.
  const last = host.querySelector(".history-list tbody tr:last-child") as HTMLElement;
  await Promise.all(last.getAnimations().map((animation) => animation.finished));
  expect(parseFloat(getComputedStyle(last).borderEndStartRadius)).toBeGreaterThan(0);
  await choose("2026");
  expect(shares()).toEqual(long);
});

it("offers no way to change anything where nothing can be changed", () => {
  show(960, [short]);
  expect(host.querySelector(".fix-start")).toBeNull();
});

/** Every part of a row inside the list, and none touching the one beside it. The smallest distance between two parts. */
function closest(lists: readonly HTMLTableElement[]): number {
  let least = Infinity;
  for (const list of lists) {
    const edge = list.getBoundingClientRect().right;
    for (const row of list.tBodies[0]?.rows ?? []) {
      const parts = [row.querySelector("time")?.firstChild, ...row.querySelectorAll("td > .amount")].map((part) => {
        const text = document.createRange();
        text.selectNodeContents(part as Node);
        return text.getBoundingClientRect();
      });
      for (const [index, part] of parts.entries()) {
        least = Math.min(least, edge - part.right);
        for (const next of parts.slice(index + 1))
          // On one line: a browser may draw the box of a text taller than its line.
          if (Math.abs(next.top - part.top) < part.height / 2) least = Math.min(least, next.left - part.right);
      }
    }
  }
  return Math.round(least);
}

it("keeps every figure whole and apart from the next, on every phone and at every text size", async () => {
  host.style.fontFamily = "var(--font-body)";
  await Promise.all(["400", "600"].map((weight) => document.fonts.load(`${weight} 16px Inter`)));
  try {
    for (const amounts of [[2_518_581], [12_518_581], [88_888_888], [112_518_581]])
      for (const size of [100, 125, 150, 200]) {
        document.documentElement.style.fontSize = `${String(size)}%`;
        for (const phone of [320, 344, 360, 375, 390, 412, 430]) {
          // The page's margin and the card's padding on a phone, on both sides.
          const lists = show(phone - 0.64 * size, amounts);
          await settled();
          expect(closest(lists), `${String(amounts[0])} at ${String(phone)}px, ${String(size)}%`).toBeGreaterThan(4);
        }
      }
  } finally {
    document.documentElement.style.removeProperty("font-size");
    host.style.removeProperty("font-family");
  }
  // 112 layouts: about 8 seconds on the runner, and more on a busy one.
}, 40_000);

it("keeps what was put in inside the list while a statement is picked, with large text on a phone", async () => {
  host.style.fontFamily = "var(--font-body)";
  try {
    for (const size of [100, 125, 150, 200]) {
      document.documentElement.style.fontSize = `${String(size)}%`;
      for (const phone of [320, 360, 390, 430]) {
        show(phone - 0.64 * size, [2_518_581], false, dates, true, 1_250_000);
        await settled();
        const start = host.querySelector<HTMLButtonElement>(".fix-start");
        if (start?.getAttribute("aria-pressed") !== "true") start?.click();
        await settled();
        const list = (host.querySelector(".history-list[data-picking]") as Element).getBoundingClientRect();
        const notes = [...host.querySelectorAll(".history-list .history-note > span")];
        expect(notes.length).toBeGreaterThan(0);
        for (const note of notes) {
          const { left, right } = note.getBoundingClientRect();
          const at = `${String(phone)}px, ${String(size)}%`;
          expect(left, at).toBeGreaterThanOrEqual(list.left);
          expect(right, at).toBeLessThanOrEqual(list.right);
        }
      }
    }
  } finally {
    document.documentElement.style.removeProperty("font-size");
    host.style.removeProperty("font-family");
  }
});
