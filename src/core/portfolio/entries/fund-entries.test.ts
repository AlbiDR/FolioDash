import { describe, expect, it } from "vitest";
import { date, euros, syntheticIsin } from "../../../../tests/fixtures/ledger-builders";
import { ZERO_CENTS } from "../../values/money";
import { fundEntries, fundEntryTotals } from "./fund-entries";
import { EMPTY_LEDGER, type Holding, type LedgerState, validateLedger } from "../ledger";
import { computeMetrics } from "../metrics";

const [A, B] = [syntheticIsin("A"), syntheticIsin("B")];

function holding(action: Holding["action"], value: number, net: number, moneyIn = 0, moneyOut = 0): Holding {
  return {
    value: euros(value),
    netInvested: euros(net),
    moneyIn: euros(moneyIn),
    moneyOut: euros(moneyOut),
    status: action === "Close" || action === "Closed" ? "closed" : "active",
    action,
    cashVerified: true,
    comment: "",
  };
}

// A is held from the start, takes money both ways on one statement, is sold, pays out afterwards and is bought again.
const ROWS: readonly (readonly [string, Readonly<Record<string, Holding>>])[] = [
  ["2026-01-31", { [A]: holding("Start", 1000, 900) }],
  ["2026-03-01", { [A]: holding("Keep", 1100, 950, 200, 150), [B]: holding("Add", 500, 480, 480) }],
  ["2026-03-31", { [A]: holding("Close", 0, -170, 0, 1120), [B]: holding("Keep", 510, 480) }],
  ["2026-04-30", { [A]: holding("Closed", 0, -180, 0, 10), [B]: holding("Keep", 520, 480) }],
  ["2026-05-31", { [A]: holding("Reopen", 300, 120, 300), [B]: holding("Keep", 530, 480) }],
];
const LEDGER: LedgerState = {
  revision: "synthetic",
  funds: [
    { isin: A, name: "Fund A", fullName: "Fund A", firstDate: date("2026-01-31") },
    { isin: B, name: "Fund B", fullName: "Fund B", firstDate: date("2026-03-01") },
  ],
  snapshots: ROWS.map(([day, holdings]) => ({
    date: date(day),
    holdings,
    fundsSubtotal: Object.values(holdings).reduce((total, one) => (total + one.value) as typeof total, ZERO_CENTS),
  })),
};

describe("fundEntries", () => {
  it("lists what every statement records, each way of one fund apart, from what the first one opens with", () => {
    expect(validateLedger(LEDGER, "valuation-date")).toEqual([]);
    expect(fundEntries(LEDGER).map((one) => [one.date, one.name, one.direction, one.cents, one.action])).toEqual([
      ["2026-01-31", "Fund A", "opening", 90000, "Start"],
      ["2026-03-01", "Fund A", "paid", 20000, "Keep"],
      ["2026-03-01", "Fund A", "received", 15000, "Keep"],
      ["2026-03-01", "Fund B", "paid", 48000, "Add"],
      ["2026-03-31", "Fund A", "received", 112000, "Close"],
      ["2026-04-30", "Fund A", "received", 1000, "Closed"],
      ["2026-05-31", "Fund A", "paid", 30000, "Reopen"],
    ]);
  });

  it("counts a statement of the first of March in March, as every month's figures do", () => {
    expect(fundEntries(LEDGER)[1]?.month).toBe("2026-03-01");
    expect(fundEntries(LEDGER)[4]?.month).toBe("2026-03-01");
  });

  it("lets only the first statement close the month before it", () => {
    const [, ...later] = LEDGER.snapshots;
    const first = { ...LEDGER.snapshots[0], date: date("2026-02-02") };
    const months = fundEntries({ ...LEDGER, snapshots: [first, ...later] } as LedgerState).map(({ month }) => month);
    expect(months.slice(0, 2)).toEqual(["2026-01-01", "2026-03-01"]);
  });
});

describe("what the entries add up to", () => {
  it("is the latest net invested", () => {
    const totals = fundEntryTotals(fundEntries(LEDGER));
    expect(totals).toEqual({ opening: 90000, paid: 98000, received: 128000, change: 60000 });
    expect(totals.change).toBe(computeMetrics(LEDGER).at(-1)?.invested);
  });

  it("is nothing for a ledger without statements, and unknown past what can be exact", () => {
    expect(fundEntries(EMPTY_LEDGER)).toEqual([]);
    expect(fundEntryTotals([])).toEqual({ opening: 0, paid: 0, received: 0, change: 0 });
    const [, entry] = fundEntries(LEDGER);
    if (entry === undefined) throw new Error("no entry");
    const huge = { ...entry, cents: Number.MAX_SAFE_INTEGER as typeof entry.cents };
    expect(fundEntryTotals([huge, huge])).toEqual({ opening: 0, paid: null, received: 0, change: null });
  });
});
