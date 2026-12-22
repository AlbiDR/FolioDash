import { render } from "preact";
import { afterEach, expect, it } from "vitest";
import type { LedgerState, Snapshot } from "../../../../../core/portfolio/ledger";
import { EMPTY_LEDGER } from "../../../../../core/portfolio/ledger";
import { SavedStatements } from "../saved/saved-statements";

const host = document.createElement("div");
document.body.append(host);
afterEach(() => {
  render(null, host);
});

/** Synthetic statements: only the date and the number of holdings are read. */
function snapshot(date: string, funds: number): Snapshot {
  const holdings = Object.fromEntries(Array.from({ length: funds }, (_, index) => [`FUND${String(index)}`, {}]));
  return { date, fundsSubtotal: 0, holdings } as unknown as Snapshot;
}
const ledger = (dates: readonly string[]): LedgerState => ({
  ...EMPTY_LEDGER,
  revision: "r",
  snapshots: dates.map((date) => snapshot(date, 3)),
});

it("shows nothing before a statement is saved", () => {
  render(<SavedStatements ledger={EMPTY_LEDGER} />, host);
  expect(host.querySelector(".saved-statements")).toBeNull();
});

it("lists the newest statements first with their fund counts, and leads on to Month by month", () => {
  render(<SavedStatements ledger={ledger(["2026-01-31", "2026-02-28", "2026-03-31"])} />, host);
  const rows = [...host.querySelectorAll(".saved-statements-list li")].map((row) => row.textContent);
  expect(rows).toHaveLength(3);
  expect(rows[0]).toContain("31 March 2026");
  expect(rows[0]).toContain("3 funds");
  expect(rows[2]).toContain("31 January 2026");
  expect(host.querySelector(".card-subtitle")?.textContent).toBe("3 statements in your spreadsheet, newest first.");
  expect(host.querySelector("a.row-link")?.getAttribute("href")).toBe("#months");
});

it("names only the six newest of a long history", () => {
  const dates = Array.from({ length: 9 }, (_, index) => `2026-0${String(index + 1)}-28`);
  render(<SavedStatements ledger={ledger(dates)} />, host);
  expect(host.querySelectorAll(".saved-statements-list li")).toHaveLength(6);
  expect(host.querySelector(".card-subtitle")?.textContent).toContain("9 statements");
});
