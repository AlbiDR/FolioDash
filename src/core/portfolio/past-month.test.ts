import { describe, expect, it } from "vitest";
import { type FundCommand, type StatementInput, applyImport } from "../statements/import-plan";
import { parseIsoDate } from "../values/iso-date";
import { parseIsin } from "../values/isin";
import { type EuroCents, ZERO_CENTS, toEuroCents } from "../values/money";
import { EMPTY_LEDGER, type LedgerState } from "./ledger";
import { computePastMonthComparison } from "./period-close";

// Dense expectations below are worked out by hand from the stated inputs.

const euros = (value: number): EuroCents => {
  const result = toEuroCents(Math.round(value * 100));
  if (result === null) throw new Error("bad amount");
  return result;
};

function isin(code: string): string {
  for (let digit = 0; digit < 10; digit++) {
    const candidate = parseIsin(`XS${code.padEnd(9, "0")}${String(digit)}`);
    if (candidate !== null) return candidate;
  }
  throw new Error("no check digit");
}

const A = isin("DENSA");

const command = (code: string, action: FundCommand["action"], extra: Partial<FundCommand> = {}): FundCommand => ({
  isin: code,
  action,
  moneyIn: ZERO_CENTS,
  moneyOut: ZERO_CENTS,
  comment: "",
  ...extra,
});

function statement(funds: readonly (readonly [string, number])[]): StatementInput {
  const listed = funds.map(([code, value]) => ({
    isin: code,
    name: `Fund ${code.slice(2, 7)}`,
    marketValue: euros(value),
  }));
  const subtotal = toEuroCents(listed.reduce((sum, fund) => sum + fund.marketValue, 0));
  if (subtotal === null) throw new Error("bad subtotal");
  return { funds: listed, fundsSubtotal: subtotal };
}

type Entry = readonly [on: string, funds: readonly (readonly [string, number])[], commands: readonly FundCommand[]];

function dense(entries: readonly Entry[]): LedgerState {
  let state = EMPTY_LEDGER;
  for (const [on, funds, commands] of entries) {
    const date = parseIsoDate(on);
    if (date === null) throw new Error("bad date");
    const next = applyImport(state, statement(funds), date, [...commands], on, "valuation-date");
    if (!next.ok) throw new Error(`${on}: ${JSON.stringify(next.issues)}`);
    state = next.state;
  }
  return state;
}

describe("past month comparison", () => {
  const history = (dates: readonly string[]): LedgerState =>
    dense(
      dates.map((on, index) => [
        on,
        [[A, 100 + index]],
        [command(A, index === 0 ? "Start" : "Keep", index === 0 ? { openingNetInvested: euros(100) } : {})],
      ]),
    );

  it("uses the target instead of the adjacent statement", () => {
    expect(computePastMonthComparison(history(["2026-11-01", "2026-11-29", "2026-12-01"]))).toMatchObject({
      target: "2026-11-01",
      from: "2026-11-01",
      to: "2026-12-01",
      gain: euros(2),
    });
  });

  it("chooses the nearest date and prefers the earlier one on a tie", () => {
    expect(computePastMonthComparison(history(["2026-10-28", "2026-11-01", "2026-11-30"]))?.from).toBe("2026-10-28");
    expect(computePastMonthComparison(history(["2026-10-25", "2026-11-01", "2026-11-30"]))?.from).toBe("2026-11-01");
  });

  it("accepts seven days and refuses eight, with no fabricated history", () => {
    expect(computePastMonthComparison(history(["2026-10-23", "2026-11-30"]))?.from).toBe("2026-10-23");
    expect(computePastMonthComparison(history(["2026-10-22", "2026-11-30"]))).toBeNull();
    expect(computePastMonthComparison(history(["2026-11-30"]))).toBeNull();
    expect(computePastMonthComparison(EMPTY_LEDGER)).toBeNull();
  });

  it("excludes deposits from gain and leaves invalid percentages unavailable", () => {
    const deposit = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-28", [[A, 120]], [command(A, "Keep", { moneyIn: euros(20) })]],
    ]);
    expect(computePastMonthComparison(deposit)).toMatchObject({ gain: ZERO_CENTS, percent: 0 });
    const withdrawal = dense([
      ["2026-01-31", [[A, 100]], [command(A, "Start", { openingNetInvested: euros(100) })]],
      ["2026-02-28", [[A, 50]], [command(A, "Keep", { moneyOut: euros(100) })]],
    ]);
    expect(computePastMonthComparison(withdrawal)).toMatchObject({ gain: euros(50), percent: null });
  });

  it("clamps month ends and handles leap years and year boundaries", () => {
    expect(computePastMonthComparison(history(["2024-02-29", "2024-03-31"]))?.target).toBe("2024-02-29");
    expect(computePastMonthComparison(history(["2025-02-28", "2025-03-31"]))?.target).toBe("2025-02-28");
    expect(computePastMonthComparison(history(["2025-12-31", "2026-01-31"]))?.target).toBe("2025-12-31");
  });
});
