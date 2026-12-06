import { describe, expect, it } from "vitest";
import { type Holding, cashUnmoved, parseLedgerState } from "./ledger";
import type { EuroCents } from "../values/money";

const holding = {
  value: 0,
  netInvested: 0,
  moneyIn: 0,
  moneyOut: 0,
  status: "closed",
  action: "Closed",
  cashVerified: true,
  comment: "",
};
const fund = { isin: "IE00000000000", name: "Fund", fullName: "Fund", firstDate: "2026-01-31" };

describe("parseLedgerState", () => {
  it.each([
    ["a null fund", { revision: "r", funds: [null], snapshots: [] }],
    [
      "a snapshot without holdings",
      { revision: "r", funds: [], snapshots: [{ date: "2026-01-31", fundsSubtotal: 0 }] },
    ],
    ["a numeric snapshot date", { revision: "r", funds: [], snapshots: [{ date: 5, fundsSubtotal: 0, holdings: {} }] }],
    [
      "a null holding",
      { revision: "r", funds: [], snapshots: [{ date: "2026-01-31", fundsSubtotal: 0, holdings: { X: null } }] },
    ],
    [
      "a holding without a comment",
      {
        revision: "r",
        funds: [],
        snapshots: [{ date: "2026-01-31", fundsSubtotal: 0, holdings: { X: { ...holding, comment: undefined } } }],
      },
    ],
    ["a numeric fund ISIN", { revision: "r", funds: [{ ...fund, isin: 5 }], snapshots: [] }],
  ])("refuses %s without throwing", (_label, value) => {
    expect(() => parseLedgerState(value)).not.toThrow();
    expect(parseLedgerState(value)).toBeNull();
  });

  it("refuses a snapshot date with surrounding spaces, because stored dates must be exact", () => {
    const value = { revision: "r", funds: [], snapshots: [{ date: " 2026-01-31", fundsSubtotal: 0, holdings: {} }] };
    expect(parseLedgerState(value)).toBeNull();
  });

  it("accepts an empty ledger", () => {
    expect(parseLedgerState({ revision: "", funds: [], snapshots: [] })).toEqual({
      revision: "",
      funds: [],
      snapshots: [],
    });
  });
});

describe("cashUnmoved", () => {
  const cents = (value: number): EuroCents => value as EuroCents;
  const kept: Holding = {
    ...holding,
    value: cents(100),
    netInvested: cents(100),
    moneyIn: cents(0),
    moneyOut: cents(0),
    status: "active",
    action: "Keep",
  };
  it("holds when the statement records no money in or out and its cash is confirmed", () => {
    expect(cashUnmoved(kept)).toBe(true);
  });
  it("does not hold when money moved, even when it nets to zero, or when the figures are reconstructed", () => {
    expect(cashUnmoved({ ...kept, moneyIn: cents(50) })).toBe(false);
    expect(cashUnmoved({ ...kept, moneyIn: cents(50), moneyOut: cents(50) })).toBe(false);
    expect(cashUnmoved({ ...kept, cashVerified: false })).toBe(false);
  });
});
