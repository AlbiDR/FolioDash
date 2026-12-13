import { render } from "preact";
import { afterEach, expect, it, vi } from "vitest";
import type { IsoDate } from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { MonthFunds } from "../months/month-funds";
import { StatementCard } from "../months/statement-card";
import { StatementPicker } from "../months/statement-picker";
import type { OverviewFund, OverviewFundLatest, OverviewMonth } from "../model/overview-model";
import "../../../shared/tokens.css";
import "../styles/summary.css";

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
  render(<StatementCard month={month} invested={cents(4_100_000)} />, host);
  expect(host.querySelector("h2")?.textContent).toBe("Statement · 15 Nov 2026");
  expect(host.querySelector("time")?.getAttribute("datetime")).toBe("2026-11-15");
  const labels = [...host.querySelectorAll(".value-ledger dt")].map((label) => label.textContent);
  expect(labels).toEqual(["Net invested", "Total gain", "Month on month", "Year to date", "Year on year"]);
  expect(host.querySelectorAll(".value-ledger-month .loss")).toHaveLength(2);
});

it("names the statements the changes were compared with in one collapsed row", () => {
  render(<StatementCard month={month} invested={cents(4_100_000)} />, host);
  const row = host.querySelector("details") as HTMLDetailsElement;
  expect(row.querySelector("summary")?.textContent).toBe("Compared with which statements");
  expect(row.open).toBe(false);
  expect(row.textContent).toContain("15 October 2026 (month on month)");
});

it("steps through the statements, newest at the top of the picker, with the position in words", () => {
  const dates = [date("2026-09-15"), date("2026-10-15"), date("2026-11-15")];
  const chosen: string[] = [];
  render(<StatementPicker dates={dates} index={1} onSelect={(next) => chosen.push(next)} />, host);
  const options = [...host.querySelectorAll("option")].map((option) => option.textContent);
  expect(options).toEqual(["15 Nov 2026", "15 Oct 2026", "15 Sep 2026"]);
  expect(host.querySelector(".statement-position")?.textContent).toBe("Statement 2 of 3");
  const [previous, next, latest] = [...host.querySelectorAll<HTMLButtonElement>(".month-actions button")];
  previous?.click();
  next?.click();
  latest?.click();
  expect(chosen).toEqual(["2026-09-15", "2026-11-15", "2026-11-15"]);
});

it("disables the steps that would leave the series", () => {
  const dates = [date("2026-10-15"), date("2026-11-15")];
  render(<StatementPicker dates={dates} index={1} onSelect={vi.fn()} />, host);
  const [previous, next, latest] = [...host.querySelectorAll<HTMLButtonElement>(".month-actions button")];
  expect([previous?.disabled, next?.disabled, latest?.disabled]).toEqual([false, true, true]);
});

const point = (value: number): OverviewFundLatest => ({
  value: cents(value),
  netInvested: cents(2_000_000),
  gain: cents(value - 2_000_000),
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
