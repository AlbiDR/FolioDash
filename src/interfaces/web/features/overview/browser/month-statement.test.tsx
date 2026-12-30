import { render, type JSX } from "preact";
import { useRef } from "preact/hooks";
import { afterEach, expect, it, vi } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { ColumnSelection } from "../months/column-selection";
import { comparisonHints, comparisonNote } from "../months/months-parts";
import { MonthFunds } from "../months/month-funds";
import { StatementCard } from "../months/statement-card";
import { StatementPicker } from "../months/statement-picker";
import type { OverviewFund, OverviewFundLatest, OverviewMonth } from "../model/overview-model";
import "../../../shared/tokens.css";
import "../styles/summary.css";
import "../../../app/styles/tables.css";
import { statementLabels } from "../../../../../core/statements/statement-labels";

const host = document.createElement("div");
host.style.width = "358px";
document.body.append(host);
afterEach(() => {
  render(null, host);
  host.replaceChildren();
});

const date = (text: string) => text as IsoDate;
const cents = (value: number) => value as EuroCents;

const month: OverviewMonth = {
  date: date("2026-11-15"),
  period: date("2026-11-01"),
  value: cents(4_424_171),
  gain: cents(324_171),
  gainPercent: 0.0791,
  monthlyGain: cents(-81_544),
  monthlyGainPercent: -0.0181,
  yearToDateGain: cents(255_485),
  yearToDatePercent: 0.0639,
  yearOverYearGain: null,
  yearOverYearPercent: null,
  previousDate: date("2026-10-15"),
  yearToDateFrom: date("2025-12-15"),
  yearOverYearFrom: null,
  funds: [],
};

it("titles the statement card with its date and keeps the Portfolio value card's ledger", () => {
  render(<StatementCard month={month} label={undefined} invested={cents(4_100_000)} />, host);
  expect(host.querySelector("h2")?.textContent).toBe("Statement · 15 November 2026");
  expect(host.querySelector("time")?.getAttribute("datetime")).toBe("2026-11-15");
  const labels = [...host.querySelectorAll(".value-ledger dt")].map((label) => label.textContent);
  expect(labels).toEqual([
    "Net invested",
    "Total gain",
    "Month on month gain",
    "Year to date gain",
    "Year on year gain",
  ]);
  expect(host.querySelectorAll(".value-ledger-month .loss")).toHaveLength(2);
});

it("names the statements the changes were compared with in a panel its one row opens", async () => {
  render(<StatementCard month={month} label={undefined} invested={cents(4_100_000)} />, host);
  const row = host.querySelector(".card-dialog > button") as HTMLButtonElement;
  expect(row.textContent).toBe("Compared with which statements");
  const panel = host.querySelector(".card-dialog > dialog") as HTMLDialogElement;
  expect(panel.open).toBe(false);
  row.click();
  await vi.waitFor(() => {
    expect(panel.open).toBe(true);
  });
  expect(panel.textContent).toContain("15 October 2026 (month on month)");
  // The panel is called by its whole title, and a small phone draws the shorter one.
  expect(panel.querySelector("h2")?.textContent).toBe("Compared with which statements");
  expect(panel.querySelector("h2 .length-stages-last")?.getAttribute("data-words")).toBe("Compared with");
});

it("names a statement once, and says why two figures are equal or point opposite ways", () => {
  const december = { ...month, yearOverYearGain: month.yearToDateGain, yearOverYearFrom: month.yearToDateFrom };
  expect(comparisonNote(december)).toContain("15 December 2025 (year to date and year on year)");
  expect(comparisonHints(december)[0]).toContain("start from the same statement");
  // A month whose two years start apart only says how euros and percentages differ, and a first month says nothing.
  expect(comparisonHints(month)).toHaveLength(1);
  expect(comparisonHints({ ...month, monthlyGain: null, yearToDateGain: null, yearOverYearGain: null })).toEqual([]);
});

it("keeps the row on the first month, where it says that nothing came before", async () => {
  const first = { ...month, monthlyGain: null, yearToDateGain: null, yearOverYearGain: null };
  render(<StatementCard month={first} label={undefined} invested={cents(4_100_000)} />, host);
  (host.querySelector(".card-dialog > button") as HTMLButtonElement).click();
  await vi.waitFor(() => {
    expect(host.querySelector(".card-dialog > dialog")?.textContent).toContain("There is no earlier month");
  });
});

it("says which month an early statement closes, since that month's column is the one tinted", () => {
  const dates = [date("2026-09-01"), date("2026-10-01"), date("2026-10-15")];
  const labels = statementLabels(dates);
  render(<StatementPicker dates={dates} labels={labels} index={1} onSelect={vi.fn()} />, host);
  expect([...host.querySelectorAll("option")].map((option) => option.textContent)).toEqual([
    "15 Oct 2026",
    "1 Oct 2026 · closes Sep 26",
    "1 Sep 2026 · closes Aug 26",
  ]);
  render(<StatementCard month={{ ...month, date: date("2026-10-01") }} label={labels[1]} invested={null} />, host);
  expect(host.querySelector("h2")?.textContent).toBe("Statement · 1 October 2026 · closes Sep 26");
});

it("steps through the statements, newest at the top of the picker, with the position in words", () => {
  const dates = [date("2026-09-15"), date("2026-10-15"), date("2026-11-15")];
  const chosen: string[] = [];
  render(<StatementPicker dates={dates} labels={[]} index={1} onSelect={(next) => chosen.push(next)} />, host);
  const options = [...host.querySelectorAll("option")].map((option) => option.textContent);
  expect(options).toEqual(["15 Nov 2026", "15 Oct 2026", "15 Sep 2026"]);
  expect(host.querySelector(".statement-position")?.textContent).toBe("Month 2 of 3");
  const [previous, next, latest] = [...host.querySelectorAll<HTMLButtonElement>(".month-actions button")];
  previous?.click();
  next?.click();
  latest?.click();
  expect(chosen).toEqual(["2026-09-15", "2026-11-15", "2026-11-15"]);
});

it("disables the steps that would leave the series", () => {
  const dates = [date("2026-10-15"), date("2026-11-15")];
  render(<StatementPicker dates={dates} labels={[]} index={1} onSelect={vi.fn()} />, host);
  const [previous, next, latest] = [...host.querySelectorAll<HTMLButtonElement>(".month-actions button")];
  expect([previous?.disabled, next?.disabled, latest?.disabled]).toEqual([false, true, true]);
});

const point = (value: number): OverviewFundLatest => ({
  value: cents(value),
  netInvested: cents(2_000_000),
  totalInvested: cents(2_000_000),
  gain: cents(value - 2_000_000),
  closedGain: cents(0),
  openGain: cents(value - 2_000_000),
  gainPercent: (value - 2_000_000) / 2_000_000,
  monthlyGain: null,
  monthlyGainPercent: null,
  share: 0.5,
});

const fund = (isin: string, name: string): OverviewFund => ({
  isin,
  name,
  fullName: name,
  status: "active",
  values: [],
  netInvested: [],
  latest: null,
});

it("shows the funds a statement held as Holdings boxes at that statement's figures, and leaves the others out", () => {
  const funds = [fund("A", "Alpha"), fund("B", "Beta")];
  const held: OverviewMonth = {
    ...month,
    funds: [{ isin: "A", status: "active", monthlyGain: null, monthlyGainPercent: null, point: point(2_402_847) }],
  };
  render(<MonthFunds funds={funds} month={held} />, host);
  expect(host.querySelector(".card-subtitle")?.textContent).toBe("1 held");
  const boxes = [...host.querySelectorAll(".holdings-list > li")];
  expect(boxes).toHaveLength(1);
  expect(boxes[0]?.querySelector(".holding-name")?.textContent).toBe("Alpha");
  expect(boxes[0]?.querySelector("a")?.getAttribute("href")).toBe("#fund/A");
});

it("keeps a fund the next statement did not hold on screen while it leaves, then drops it", async () => {
  const funds = [fund("A", "Alpha"), fund("B", "Beta")];
  const both: OverviewMonth = {
    ...month,
    funds: [
      { isin: "A", status: "active", monthlyGain: null, monthlyGainPercent: null, point: point(2_402_847) },
      { isin: "B", status: "active", monthlyGain: null, monthlyGainPercent: null, point: point(1_500_000) },
    ],
  };
  const onlyA: OverviewMonth = { ...both, funds: [both.funds[0] as (typeof both.funds)[number]] };
  render(<MonthFunds funds={funds} month={both} />, host);
  render(<MonthFunds funds={funds} month={onlyA} />, host);
  const leaving = host.querySelector(".holdings-list > li.row-leaving");
  expect(leaving?.querySelector(".holding-name")?.textContent).toBe("Beta");
  expect(leaving?.hasAttribute("inert")).toBe(true);
  expect(host.querySelector(".card-subtitle")?.textContent).toBe("1 held");
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".holdings-list > li")).toHaveLength(1);
  });
});

it("gives the place of a fund that is gone to the one that comes, while the old one fades there", async () => {
  const funds = [fund("A", "Alpha"), fund("B", "Beta")];
  const only = (isin: string): OverviewMonth => ({
    ...month,
    funds: [{ isin, status: "active", monthlyGain: null, monthlyGainPercent: null, point: point(2_402_847) }],
  });
  render(<MonthFunds funds={funds} month={only("A")} />, host);
  render(<MonthFunds funds={funds} month={only("B")} />, host);
  const boxes = [...host.querySelectorAll<HTMLElement>(".holdings-list > li")];
  const leaving = boxes.find((box) => box.classList.contains("row-leaving"));
  const arriving = boxes.find((box) => !box.classList.contains("row-leaving"));
  expect(leaving?.style.position).toBe("absolute");
  expect(arriving?.getBoundingClientRect().top).toBeCloseTo(leaving?.getBoundingClientRect().top ?? 0, 0);
  await vi.waitFor(() => {
    expect(host.querySelectorAll(".holdings-list > li")).toHaveLength(1);
  });
});

function Table(props: { readonly selected: number }): JSX.Element {
  const region = useRef<HTMLDivElement>(null);
  return (
    <div ref={region} class="table-scroll flat" style={{ position: "relative", overflow: "auto" }}>
      <table class="matrix">
        <thead>
          <tr>
            {[0, 1, 2].map((column) => (
              <th key={column} class={column === props.selected ? "matrix-selected" : ""} style={{ width: "100px" }}>
                {column}
              </th>
            ))}
          </tr>
        </thead>
      </table>
      <ColumnSelection region={region} choice={String(props.selected)} />
    </div>
  );
}

it("lays the column tint over the chosen statement's column and moves it when another is chosen", async () => {
  render(<Table selected={0} />, host);
  const tint = (): DOMRect => (host.querySelector(".matrix-selection") as HTMLElement).getBoundingClientRect();
  const column = (index: number): DOMRect =>
    (host.querySelectorAll("th")[index] as HTMLElement).getBoundingClientRect();
  await vi.waitFor(() => {
    expect(host.querySelector(".matrix-selection")).not.toBeNull();
  });
  expect(tint().left).toBeCloseTo(column(0).left, 0);
  expect(tint().width).toBeCloseTo(column(0).width, 0);
  // Behind the table but in front of its card: without a stacking context here the card's own colour covers the tint.
  const region = (host.querySelector(".matrix-selection") as HTMLElement).parentElement as HTMLElement;
  expect(getComputedStyle(region).isolation).toBe("isolate");
  render(<Table selected={2} />, host);
  // The tint is laid out at the new column at once and only its drawing glides, so it settles exactly on it.
  await vi.waitFor(() => {
    expect(tint().left).toBeCloseTo(column(2).left, 0);
  });
});

it("lays the column tint on its column when it is measured while the card still arrives", async () => {
  host.style.scale = "0.9";
  try {
    render(<Table selected={2} />, host);
    await vi.waitFor(() => {
      expect(host.querySelector(".matrix-selection")).not.toBeNull();
    });
  } finally {
    host.style.scale = "";
  }
  const tint = (host.querySelector(".matrix-selection") as HTMLElement).getBoundingClientRect();
  const column = (host.querySelectorAll("th")[2] as HTMLElement).getBoundingClientRect();
  expect(tint.left).toBeCloseTo(column.left, 0);
  expect(tint.width).toBeCloseTo(column.width, 0);
});
