import { expect, it } from "vitest";
import { date, euros, syntheticIsin } from "../../../tests/fixtures/ledger-builders";
import type { LedgerState } from "../portfolio/ledger";
import { crossedFunds } from "./crossed-funds";

const [ONE, TWO] = [syntheticIsin("ONE"), syntheticIsin("TWO")];
const fund = (isin: string, fullName: string) => ({ isin, name: "Own label", fullName, firstDate: date("2026-01-31") });
const saved: LedgerState = { revision: "r", snapshots: [], funds: [fund(ONE, "Fund One"), fund(TWO, "Fund Two")] };
const statement = (...names: readonly (readonly [string, string])[]) => ({
  funds: names.map(([isin, name]) => ({ isin, name, marketValue: euros(10) })),
  fundsSubtotal: euros(10 * names.length),
});

it("finds two known funds listed under each other's ISIN", () => {
  const found = crossedFunds(saved, statement([ONE, "Fund Two"], [TWO, "Fund One"]));
  expect(found.map((issue) => issue.isin)).toEqual([ONE, TWO]);
  expect(found[0]?.message).toContain("In your saved statements that ISIN is Fund One.");
});

it("leaves alone the same names, a fund the bank renamed, and a fund it lists for the first time", () => {
  expect(crossedFunds(saved, statement([ONE, " fund  ONE "], [TWO, "Fund Two"]))).toEqual([]);
  expect(crossedFunds(saved, statement([ONE, "Fund One Plus"], [TWO, "Fund Two"]))).toEqual([]);
  expect(crossedFunds(saved, statement([syntheticIsin("NEW"), "Fund One"]))).toEqual([]);
});
