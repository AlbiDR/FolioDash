import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { PrivacyProvider } from "../../../presentation/privacy/privacy";
import { FundView } from "../fund-view";
import type { OverviewFund, OverviewModel } from "../model/overview-model";
// In the app's order (app/main.tsx): two rules of one strength are settled by which comes last.
import "../../../shared/tokens.css";
import "../../../app/styles/shell.css";
import "../../../app/styles/controls-and-charts.css";
import "../../../app/styles/tables.css";
import "../styles/fund.css";
import "../styles/holdings-rows.css";

// The 12 newest statements are two tables, side by side where the card has room and one list where it has not. As one
// list they once had column widths of their own, so the Value column jumped after the sixth row.
const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const cents = (value: number) => value as EuroCents;
const dates = Array.from({ length: 12 }, (_, index) => `2026-${String(index + 1).padStart(2, "0")}-15` as IsoDate);
const [short, long] = [950, 1_234_567_890];

function show(width: number, amounts: readonly number[], hidden = false): readonly HTMLTableElement[] {
  const values = dates.map((_, index) => cents(amounts[index % amounts.length] ?? 0));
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
  const model = { dates, labels: new Map(), months: [], funds: [fund] } as unknown as OverviewModel;
  host.style.width = `${String(width)}px`;
  render(
    <PrivacyProvider hidden={hidden}>
      <FundView model={model} isin={fund.isin} range="All" onRangeChange={() => undefined} />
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
      return [Math.round(left * 10) / 10, Math.round(right * 10) / 10];
    }),
  );
const line = (row: HTMLTableRowElement | undefined) =>
  [...(row?.cells ?? [])].map((cell) => getComputedStyle(cell).borderBottom);

it.each([
  ["short amounts at 360", 360, [short], false],
  ["short amounts at 390", 390, [short], false],
  ["long amounts at 360", 360, [long], false],
  ["short and long amounts at 390", 390, [short, long, long], false],
  ["hidden amounts at 360", 360, [short, long], true],
  ["hidden amounts at 390", 390, [long], true],
] as const)("reads as one list on a phone: %s", (_, screen, amounts, hidden) => {
  // What the card leaves its content on a screen this wide.
  const [first, second] = show(screen - 64, amounts, hidden) as [HTMLTableElement, HTMLTableElement];
  expect([rows(first).length, rows(second).length]).toEqual([6, 6]);
  const columns = [...edges(first), ...edges(second)];
  for (const row of columns) expect(row).toEqual(columns[0]);
  // Every row has the same line under it, the last one too, and the second half starts where the first one ends.
  expect(line(rows(first)[0])[0]).toMatch(/^1px solid/);
  for (const row of [...rows(first), ...rows(second)]) expect(line(row)).toEqual(line(rows(first)[0]));
  const gap =
    (rows(second)[0]?.getBoundingClientRect().top ?? 0) - (rows(first)[5]?.getBoundingClientRect().bottom ?? 0);
  expect(Math.abs(gap)).toBeLessThan(0.6);
});

it("keeps the second half's column names in its table, without showing them twice on a phone", () => {
  const second = show(326, [short])[1] as HTMLTableElement;
  expect([...(second.tHead?.rows[0]?.cells ?? [])].map((cell) => [cell.scope, cell.textContent])).toEqual([
    ["col", "Statement"],
    ["col", "Value"],
    ["col", "Net invested"],
  ]);
  const heading = second.tHead as HTMLTableSectionElement;
  expect(getComputedStyle(heading).display).toBe("table-header-group");
  expect(heading.getBoundingClientRect().height).toBeLessThan(1);
  for (const cell of heading.rows[0]?.cells ?? []) expect(getComputedStyle(cell).clipPath).toBe("inset(50%)");
});

it("sets the halves side by side where there is room, each with its heading and a line under its last row", () => {
  const [first, second] = show(960, [short]) as [HTMLTableElement, HTMLTableElement];
  const [left, right] = [first.getBoundingClientRect(), second.getBoundingClientRect()];
  expect(right.top).toBe(left.top);
  expect(right.left).toBeGreaterThan(left.right);
  expect(second.tHead?.getBoundingClientRect().height).toBe(first.tHead?.getBoundingClientRect().height);
  expect(second.tHead?.getBoundingClientRect().height).toBeGreaterThan(20);
  for (const half of [first, second]) expect(line(rows(half)[5])[0]).toMatch(/^1px solid/);
});
