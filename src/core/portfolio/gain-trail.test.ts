import { describe, expect, it } from "vitest";
import { type FundCommand, type StatementInput, applyImport } from "../statements/import-plan";
import { type IsoDate, parseIsoDate } from "../values/iso-date";
import { parseIsin } from "../values/isin";
import { type EuroCents, ZERO_CENTS, toEuroCents } from "../values/money";
import { EMPTY_LEDGER, type LedgerState } from "./ledger";
import { computeGainTrail } from "./gain-trail";
import { computePastMonthComparison, computePeriodCloseMetrics } from "./period-close";

// Expectations are worked out by hand from the stated inputs.

const euros = (value: number): EuroCents => {
  const result = toEuroCents(Math.round(value * 100));
  if (result === null) throw new Error("bad amount");
  return result;
};

const day = (on: string): IsoDate => {
  const date = parseIsoDate(on);
  if (date === null) throw new Error("bad date");
  return date;
};

function isin(code: string): string {
  for (let digit = 0; digit < 10; digit++) {
    const candidate = parseIsin(`XS${code.padEnd(9, "0")}${String(digit)}`);
    if (candidate !== null) return candidate;
  }
  throw new Error("no check digit");
}

const A = isin("TRAIL");

const command = (action: FundCommand["action"], extra: Partial<FundCommand> = {}): FundCommand => ({
  isin: A,
  action,
  moneyIn: ZERO_CENTS,
  moneyOut: ZERO_CENTS,
  comment: "",
  ...extra,
});

const statement = (value: number): StatementInput => ({
  funds: [{ isin: A, name: "Fund TRAIL", marketValue: euros(value) }],
  fundsSubtotal: euros(value),
});

function ledger(entries: readonly (readonly [string, number, FundCommand])[]): LedgerState {
  let state = EMPTY_LEDGER;
  for (const [on, value, entry] of entries) {
    const next = applyImport(state, statement(value), day(on), [entry], on, "valuation-date");
    if (!next.ok) throw new Error(`${on}: ${JSON.stringify(next.issues)}`);
    state = next.state;
  }
  return state;
}

describe("gain trail", () => {
  const state = ledger([
    ["2025-12-31", 100, command("Start", { openingNetInvested: euros(100) })],
    ["2026-01-15", 95, command("Keep")],
    // A deposit of 20 is not a gain: value 135 against 120 invested is a gain of 15.
    ["2026-02-06", 135, command("Keep", { moneyIn: euros(20) })],
    ["2026-03-02", 130.5, command("Keep")],
  ]);

  it("starts at zero on the opening statement and keeps every later statement", () => {
    expect(computeGainTrail(state, day("2026-01-15"))).toEqual([
      { date: "2026-01-15", change: ZERO_CENTS },
      { date: "2026-02-06", change: euros(20) },
      { date: "2026-03-02", change: euros(15.5) },
    ]);
  });

  it("ends exactly on the period figures it explains", () => {
    const latest = computePeriodCloseMetrics(state).at(-1);
    const from = latest?.yearToDateFrom;
    if (latest == null || from == null) throw new Error("no year to date");
    expect(computeGainTrail(state, from).at(-1)?.change).toBe(latest.yearToDateGain);
    const past = computePastMonthComparison(state);
    if (past === null) throw new Error("no past month");
    expect(computeGainTrail(state, past.from).at(-1)?.change).toBe(past.gain);
  });

  it("is empty when the opening statement is not recorded", () => {
    expect(computeGainTrail(state, day("2026-01-01"))).toEqual([]);
    expect(computeGainTrail(EMPTY_LEDGER, day("2026-01-01"))).toEqual([]);
  });
});
