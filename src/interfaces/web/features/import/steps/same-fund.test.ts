import { describe, expect, it } from "vitest";
import { EMPTY_LEDGER, type LedgerState } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { nameFundId } from "../../../../../core/values/isin";
import { command, date, euros, syntheticIsin } from "../../../../../../tests/fixtures/ledger-builders";
import { TWO_FUNDS, sameFunds } from "./same-fund";

const [ONE, TWO] = [nameFundId("Global Equity"), nameFundId("Euro Bonds")];
const [A, B] = [syntheticIsin("FUNDA"), syntheticIsin("FUNDB")];
const statement = (...isins: readonly string[]) => ({
  funds: isins.map((isin) => ({ isin, name: `Bank ${isin}`, marketValue: euros(100) })),
  fundsSubtotal: euros(100 * isins.length),
  categories: [],
  total: null,
  adjustments: [],
});

function typed(...isins: readonly string[]): LedgerState {
  const result = applyImport(
    EMPTY_LEDGER,
    statement(...isins),
    date("2026-01-31"),
    isins.map((isin) => command(isin, "Start", { openingNetInvested: euros(90) })),
    "first",
  );
  if (!result.ok) throw new Error("Invalid synthetic ledger");
  return result.state;
}

describe("a typed fund that a bank file may list under its ISIN", () => {
  it("is asked about, and joined only on the person's word", () => {
    const open = sameFunds(typed(ONE), statement(A), {}, {});
    expect(open.asked.map((fund) => [fund.isin, fund.candidates.map((item) => item.isin), fund.answer])).toEqual([
      [ONE, [A], ""],
    ]);
    expect(open.joined).toEqual([]);
    expect(sameFunds(typed(ONE), statement(A), {}, { [ONE]: A }).joined).toEqual([{ isin: ONE, listedAs: A }]);
    expect(sameFunds(typed(ONE), statement(A), {}, { [ONE]: TWO_FUNDS }).joined).toEqual([]);
  });

  it("is not asked about again once it was joined", () => {
    expect(sameFunds(typed(ONE), statement(A), { [A]: ONE }, {})).toEqual({
      asked: [],
      joined: [{ isin: ONE, listedAs: A }],
    });
  });

  it("offers a fund of the file to one typed fund only", () => {
    const result = sameFunds(typed(ONE, TWO), statement(A, B), {}, { [ONE]: A });
    expect(result.asked.find((fund) => fund.isin === TWO)?.candidates.map((fund) => fund.isin)).toEqual([B]);
  });

  it("asks nothing when the file has no fund the history does not know", () => {
    expect(sameFunds(typed(ONE, A), statement(A), {}, {})).toEqual({ asked: [], joined: [] });
    expect(sameFunds(typed(A), statement(A, B), {}, {})).toEqual({ asked: [], joined: [] });
  });
});
