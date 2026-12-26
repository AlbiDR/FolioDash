import { describe, expect, it } from "vitest";
import { type FundCommand, applyImport } from "../statements/import-plan";
import { dayNumber } from "../values/iso-date";
import { EMPTY_LEDGER, type LedgerState } from "./ledger";
import { fundReturn, portfolioReturn, reportPoints } from "./metrics";
import { fundMoneyWeighted, moneyWeightedPeriodReturn, portfolioMoneyWeighted, timingEffect } from "./money-weighted";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../tests/fixtures/ledger-builders";

// Every expected figure below was worked out by hand from the stated inputs, independently of the solver.

const A = syntheticIsin("MWRFA");

type Entry = readonly [on: string, value: number, commands: readonly FundCommand[]];

function history(entries: readonly Entry[]): LedgerState {
  let state = EMPTY_LEDGER;
  for (const [on, value, commands] of entries) {
    // A fund sold in full is absent from the bank's statement.
    const funds: [string, number][] = value === 0 ? [] : [[A, value]];
    const next = applyImport(state, fundStatement(funds), date(on), [...commands], on, "valuation-date");
    if (!next.ok) throw new Error(`${on}: ${JSON.stringify(next.issues)}`);
    state = next.state;
  }
  return state;
}

const start = (value: number) => command(A, "Start", { openingNetInvested: euros(value) });
const keep = (moneyIn = 0) => command(A, "Keep", moneyIn === 0 ? {} : { moneyIn: euros(moneyIn) });

describe("moneyWeightedPeriodReturn", () => {
  it("without cash in between equals the plain change in value", () => {
    expect(
      moneyWeightedPeriodReturn([
        { day: 0, cents: -10_000 },
        { day: 90, cents: 11_000 },
      ]),
    ).toBeCloseTo(0.1, 12);
  });

  it("solves a deposit at the half-way point exactly", () => {
    // -100x - 100 sqrt(x) + 231 = 0; with y = sqrt(x): 100y^2 + 100y - 231 = 0, so y = 1.1 and x = 1.21.
    const flows = [
      { day: 0, cents: -10_000 },
      { day: 100, cents: -10_000 },
      { day: 200, cents: 23_100 },
    ];
    expect(moneyWeightedPeriodReturn(flows)).toBeCloseTo(0.21, 12);
  });

  it("measures the period over every statement, also those where no money moved", () => {
    // 10,000 paid in half-way through a 200-day period: 10,000 sqrt(x) = 12,100, so sqrt(x) = 1.21 and x = 1.4641.
    const flows = [
      { day: 0, cents: 0 },
      { day: 50, cents: 0 },
      { day: 100, cents: -10_000 },
      { day: 150, cents: 0 },
      { day: 200, cents: 12_100 },
    ];
    expect(moneyWeightedPeriodReturn(flows)).toBeCloseTo(0.4641, 12);
    // A last statement with no money moved still lengthens the period: 10,000 x = 12,100 sqrt(x), the same answer.
    expect(
      moneyWeightedPeriodReturn([
        { day: 0, cents: -10_000 },
        { day: 100, cents: 12_100 },
        { day: 200, cents: 0 },
      ]),
    ).toBeCloseTo(0.4641, 12);
  });

  it("gives the same answer to the last bit with and without statements where no money moved", () => {
    const moved = [
      { day: 0, cents: -10_000 },
      { day: 100, cents: -3_333 },
      { day: 200, cents: 17_777 },
    ];
    const between = [30, 60, 99, 140, 199].map((day) => ({ day, cents: 0 }));
    const all = [...moved, ...between].sort((left, right) => left.day - right.day);
    expect(moneyWeightedPeriodReturn(all)).not.toBeNull();
    expect(moneyWeightedPeriodReturn(all)).toBe(moneyWeightedPeriodReturn(moved));
  });

  it("is unavailable when the flows have two answers, no answer or no length", () => {
    // -100x + 230 sqrt(x) - 132 = 0 has y = 1.1 and y = 1.2: two answers, so none is given.
    expect(
      moneyWeightedPeriodReturn([
        { day: 0, cents: -10_000 },
        { day: 50, cents: 23_000 },
        { day: 100, cents: -13_200 },
      ]),
    ).toBeNull();
    // Money paid in and nothing back: no growth makes the flows balance.
    expect(
      moneyWeightedPeriodReturn([
        { day: 0, cents: -10_000 },
        { day: 30, cents: -5_000 },
      ]),
    ).toBeNull();
    expect(
      moneyWeightedPeriodReturn([
        { day: 5, cents: -10_000 },
        { day: 5, cents: 11_000 },
      ]),
    ).toBeNull();
    expect(
      moneyWeightedPeriodReturn([
        { day: 0, cents: 0 },
        { day: 30, cents: 0 },
      ]),
    ).toBeNull();
    // Flows that balance at every growth rate have no single answer.
    expect(
      moneyWeightedPeriodReturn([
        { day: 0, cents: 0 },
        { day: 10, cents: 500 },
        { day: 10, cents: -500 },
      ]),
    ).toBeNull();
  });

  it("refuses malformed flows", () => {
    expect(moneyWeightedPeriodReturn([])).toBeNull();
    expect(moneyWeightedPeriodReturn([{ day: 0, cents: -100 }])).toBeNull();
    expect(
      moneyWeightedPeriodReturn([
        { day: Number.NaN, cents: -100 },
        { day: 10, cents: 110 },
      ]),
    ).toBeNull();
    expect(
      moneyWeightedPeriodReturn([
        { day: 0, cents: -100.5 },
        { day: 10, cents: 110 },
      ]),
    ).toBeNull();
  });
});

describe("portfolio and fund money-weighted returns", () => {
  it("equals the time-weighted return when both halves grow alike", () => {
    // 100 grows 10% to 110, 100 is added on 11 April (day 100), and 210 grows 10% to 231 on 20 July (day 200).
    const state = history([
      ["2026-01-01", 100, [start(100)]],
      ["2026-04-11", 210, [keep(100)]],
      ["2026-07-20", 231, [keep()]],
    ]);
    const points = reportPoints(state);
    expect(portfolioReturn(points, 0, 2)).toBeCloseTo(0.21, 12);
    expect(portfolioMoneyWeighted(points, 0, 2)).toBeCloseTo(0.21, 12);
    expect(fundMoneyWeighted(points, A, 0, 2)).toBeCloseTo(0.21, 12);
    expect(timingEffect(portfolioMoneyWeighted(points, 0, 2), portfolioReturn(points, 0, 2))).toBeCloseTo(0, 10);
  });

  // FundA: its price goes 1, 2, 1.5, 3, 2.5, 4 (up 300%). Units are bought at the two peaks, price 2 and price 3.
  const peaks: Entry[] = [
    ["2026-01-30", 100, [start(100)]], // 100 units at 1
    ["2026-02-27", 1200, [keep(1000)]], // 100 units worth 200, plus 1,000 buys 500 units at 2
    ["2026-03-31", 900, [keep()]], // 600 units at 1.5
    ["2026-04-30", 2700, [keep(900)]], // worth 1,800, plus 900 buys 300 units at 3
    ["2026-05-29", 2250, [keep()]], // 900 units at 2.5
    ["2026-06-30", 3600, [keep()]], // 900 units at 4
  ];

  it("separates the fund's 300% from a result hurt by buying at the peaks", () => {
    const points = reportPoints(history(peaks));
    // Steps: 200/100, 900/1,200, 1,800/900, 2,250/2,700, 3,600/2,250 = 2 x 0.75 x 2 x 5/6 x 1.6 = 4.
    const fund = fundReturn(points, A, 0, 5);
    expect(fund).toBeCloseTo(3, 12);
    const yours = fundMoneyWeighted(points, A, 0, 5);
    if (yours === null) throw new Error("expected an answer");
    // The defining equation, evaluated independently: paid 100, 1,000 and 900, holding 3,600 at the end.
    const days = peaks.map(([on]) => dayNumber(date(on)) - dayNumber(date("2026-01-30")));
    const length = days[5] ?? 0;
    const growth = 1 + yours;
    const atEnd =
      -100 * growth ** 1 -
      1000 * growth ** ((length - (days[1] ?? 0)) / length) -
      900 * growth ** ((length - (days[3] ?? 0)) / length) +
      3600;
    expect(Math.abs(atEnd)).toBeLessThan(1e-6);
    // About +148% for the money put in: the timing cost roughly 150 percentage points.
    expect(yours).toBeGreaterThan(1.3);
    expect(yours).toBeLessThan(1.7);
    expect(timingEffect(yours, fund)).toBeLessThan(-1.3);
  });

  it("shows a positive timing effect when the same fund is bought in the dips", () => {
    // Same prices; the money goes in at 1.5 (600 buys 400 units) and at 2.5 (1,000 buys 400 units).
    const dips: Entry[] = [
      ["2026-01-30", 100, [start(100)]],
      ["2026-02-27", 200, [keep()]],
      ["2026-03-31", 750, [keep(600)]], // 100 units at 1.5 plus 400 bought
      ["2026-04-30", 1500, [keep()]], // 500 units at 3
      ["2026-05-29", 2250, [keep(1000)]], // 500 units at 2.5 plus 400 bought
      ["2026-06-30", 3600, [keep()]], // 900 units at 4
    ];
    const points = reportPoints(history(dips));
    const fund = fundReturn(points, A, 0, 5);
    expect(fund).toBeCloseTo(3, 12);
    expect(timingEffect(fundMoneyWeighted(points, A, 0, 5), fund)).toBeGreaterThan(0);
  });

  it("is unavailable for a fund reopened inside the period, as its time-weighted return is", () => {
    const state = history([
      ["2026-01-30", 100, [start(100)]],
      ["2026-02-27", 0, [command(A, "Close", { moneyOut: euros(104) })]],
      ["2026-03-31", 50, [command(A, "Reopen", { moneyIn: euros(50) })]],
    ]);
    const points = reportPoints(state);
    expect(fundReturn(points, A, 0, 2)).toBeNull();
    expect(fundMoneyWeighted(points, A, 0, 2)).toBeNull();
    expect(timingEffect(null, 0.1)).toBeNull();
    expect(timingEffect(0.1, null)).toBeNull();
    expect(timingEffect(Number.POSITIVE_INFINITY, 0)).toBeNull();
  });

  it("is unavailable for a period that is empty, reversed, beyond the history or before the fund is held", () => {
    const points = reportPoints(
      history([
        ["2026-01-30", 100, [start(100)]],
        ["2026-02-27", 110, [keep()]],
      ]),
    );
    expect(portfolioMoneyWeighted(points, 1, 1)).toBeNull();
    expect(portfolioMoneyWeighted(points, 1, 0)).toBeNull();
    expect(portfolioMoneyWeighted(points, 5, 6)).toBeNull();
    expect(portfolioMoneyWeighted(points, 0, 4)).toBeNull();
    expect(fundMoneyWeighted(points, syntheticIsin("OTHER"), 0, 1)).toBeNull();
    expect(portfolioMoneyWeighted(points, 0, 1)).toBeCloseTo(0.1, 12);
  });
});
