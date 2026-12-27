import { describe, expect, it } from "vitest";
import { command, date, euros, fundStatement, syntheticIsin } from "../../../tests/fixtures/ledger-builders";
import { applyImport, type FundCommand } from "./import-plan";
import { EMPTY_LEDGER, type LedgerState } from "../portfolio/ledger";
import { computeMetrics } from "../portfolio/metrics";
import { latestStep, stepResult, valueAtSamePrice } from "./statement-step";

const [A, B, C] = [syntheticIsin("AAA"), syntheticIsin("BBB"), syntheticIsin("CCC")];

function next(state: LedgerState, on: string, funds: [string, number][], commands: FundCommand[]): LedgerState {
  const result = applyImport(state, fundStatement(funds), date(on), commands, on, "valuation-date");
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.state;
}

const first = next(
  EMPTY_LEDGER,
  "2026-12-15",
  [
    [A, 10_000],
    [B, 6_000],
  ],
  [
    command(A, "Start", { openingNetInvested: euros(8_000) }),
    command(B, "Start", { openingNetInvested: euros(5_000) }),
  ],
);

describe("what a value means once money moved", () => {
  it("takes money out of the gain and out of the loss", () => {
    const step = { before: euros(10_000), moneyIn: euros(0), moneyOut: euros(2_000) };
    expect(stepResult({ ...step, now: euros(8_000) })).toBe(0);
    // The value that was left as it was, although 2.000 had been taken out, is a gain of 2.000 and is shown as one.
    expect(stepResult({ ...step, now: euros(10_000) })).toBe(euros(2_000));
    expect(stepResult({ ...step, moneyIn: euros(500), now: euros(8_400) })).toBe(euros(-100));
  });
  it("offers the value at the same price, and none when more was taken out than there was", () => {
    expect(valueAtSamePrice({ before: euros(100), moneyIn: euros(20), moneyOut: euros(50) })).toBe(euros(70));
    expect(valueAtSamePrice({ before: euros(100), moneyIn: euros(0), moneyOut: euros(100) })).toBe(0);
    expect(valueAtSamePrice({ before: euros(100), moneyIn: euros(0), moneyOut: euros(101) })).toBeNull();
  });
});

describe("the latest statement against the one before", () => {
  it("says nothing for a first statement", () => {
    expect(latestStep(EMPTY_LEDGER)).toBeNull();
    expect(latestStep(first)).toBeNull();
  });
  it("explains the whole change of each fund and of the portfolio, a sale and a new fund included", () => {
    const state = next(
      first,
      "2026-12-27",
      [
        [A, 8_040],
        [C, 1_012],
      ],
      [
        command(A, "Keep", { moneyOut: euros(2_000) }),
        command(C, "Add", { moneyIn: euros(1_000) }),
        command(B, "Close", { moneyOut: euros(6_050) }),
      ],
    );
    const step = latestStep(state);
    expect(step?.funds[A]?.result).toBe(euros(40));
    expect(step?.funds[B]).toEqual({
      before: euros(6_000),
      moneyIn: 0,
      moneyOut: euros(6_050),
      now: 0,
      result: euros(50),
    });
    expect(step?.funds[C]?.result).toBe(euros(12));
    expect(step?.portfolio).toEqual({
      before: euros(16_000),
      moneyIn: euros(1_000),
      moneyOut: euros(8_050),
      now: euros(9_052),
      result: euros(102),
    });
    // The same change in gain that Month by month and the Portfolio report.
    expect(step?.portfolio.result).toBe(computeMetrics(state).at(-1)?.periodGain);
    expect(step?.gain).toEqual({ before: euros(3_000), now: euros(3_102) });
  });
});
