import { describe, expect, it } from "vitest";
import { applyImport } from "../statements/import-plan";
import { parseIsoDate } from "../values/iso-date";
import { EMPTY_LEDGER, type LedgerState } from "./ledger";
import { computePeriodCloseMetrics, computeYearTotals } from "./period-close";
import { command, euros, fundStatement, syntheticIsin } from "../../../tests/fixtures/ledger-builders";

// Expectations are worked out by hand: one fund, no money in or out, so each step's return is the value's growth.

const A = syntheticIsin("YEARA");

function history(entries: readonly (readonly [on: string, value: number])[]): LedgerState {
  let state = EMPTY_LEDGER;
  entries.forEach(([on, value], index) => {
    const date = parseIsoDate(on);
    if (date === null) throw new Error("bad date");
    const action = index === 0 ? command(A, "Start", { openingNetInvested: euros(100) }) : command(A, "Keep");
    const next = applyImport(state, fundStatement([[A, value]]), date, [action], on, "valuation-date");
    if (!next.ok) throw new Error(`${on}: ${JSON.stringify(next.issues)}`);
    state = next.state;
  });
  return state;
}

describe("computeYearTotals", () => {
  const state = history([
    ["2024-07-31", 100],
    ["2024-08-31", 110],
    // No close for September to November, so December has no month-on-month return.
    ["2024-12-31", 121],
    ["2025-11-30", 127.05],
    ["2025-12-31", 133.1],
    ["2026-01-31", 139.76],
    // No February close; March is unfinished.
    ["2026-03-20", 146.41],
  ]);
  const totals = computeYearTotals(state);

  it("gives one total per reporting year, oldest first", () => {
    expect(totals.map((total) => total.year)).toEqual([2024, 2025, 2026]);
    expect(totals.map((total) => total.to)).toEqual(["2024-12-31", "2025-12-31", "2026-03-20"]);
  });

  it("measures a partial first year from the first statement and names it by its first month with a return", () => {
    // 110/100 then 121/110 compounds to 121/100.
    expect(totals[0]).toMatchObject({ year: 2024, partial: true, firstMonth: 8 });
    expect(totals[0]?.percent).toBeCloseTo(0.21, 12);
  });

  it("measures a full past year from the previous December's close, across a month with no return", () => {
    // 127.05/121 then 133.10/127.05 compounds to 133.10/121; November has no October close, so only December has a cell.
    expect(totals[1]).toMatchObject({ year: 2025, partial: false, firstMonth: 12 });
    expect(totals[1]?.percent).toBeCloseTo(0.1, 12);
  });

  it("makes the current year's total exactly Year to date, unfinished month included", () => {
    const latest = computePeriodCloseMetrics(state).at(-1);
    expect(totals[2]).toMatchObject({ year: 2026, partial: false, firstMonth: 1 });
    expect(totals[2]?.percent).toBe(latest?.yearToDatePercent);
    // 146.41/133.10, although March has no month cell: the cells are never compounded again.
    expect(totals[2]?.percent).toBeCloseTo(146.41 / 133.1 - 1, 12);
  });

  it("gives no total to a year with no return, such as a first year of one statement", () => {
    const short = computeYearTotals(
      history([
        ["2025-12-31", 100],
        ["2026-01-31", 102],
      ]),
    );
    expect(short[0]).toEqual({ year: 2025, percent: null, firstMonth: null, partial: true, to: "2025-12-31" });
    expect(short[1]).toMatchObject({ year: 2026, partial: false, firstMonth: 1 });
    expect(short[1]?.percent).toBeCloseTo(0.02, 12);
  });

  it("gives a first year that starts in January the same total as Year to date", () => {
    const fromJanuary = history([
      ["2026-01-30", 100],
      ["2026-02-27", 103],
      ["2026-03-31", 101],
    ]);
    const [only] = computeYearTotals(fromJanuary);
    expect(only?.partial).toBe(true);
    expect(only?.percent).toBeCloseTo(
      computePeriodCloseMetrics(fromJanuary).at(-1)?.yearToDatePercent ?? Number.NaN,
      12,
    );
  });

  it("gives the same totals from month rows the caller already has", () => {
    expect(computeYearTotals(state, computePeriodCloseMetrics(state))).toEqual(totals);
  });

  it("has nothing for an empty ledger", () => {
    expect(computeYearTotals(EMPTY_LEDGER)).toEqual([]);
  });
});
