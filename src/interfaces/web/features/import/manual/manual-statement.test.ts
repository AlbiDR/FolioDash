import { describe, expect, it } from "vitest";
import type { PlanRow } from "../../../../../core/statements/import-plan";
import { type EuroCents, ZERO_CENTS } from "../../../../../core/values/money";
import { euros } from "../../../../../../tests/fixtures/ledger-builders";
import { BLANK, build } from "../cash-answers";
import { prepareManualStatement, wrongParts } from "./manual-statement";
const row = { name: "Synthetic fund", isin: "IE0004445015", amount: "10.000,25" };
describe("manual statement validation", () => {
  it("says which part of a fund is wrong, and takes a blank known value as unchanged", () => {
    expect(wrongParts(row)).toEqual({ name: false, isin: false, amount: false });
    expect(wrongParts({ name: " ", isin: "IE0004445016", amount: "-1,00" })).toEqual({
      name: true,
      isin: true,
      amount: true,
    });
    expect(wrongParts({ ...row, amount: "" }).amount).toBe(true);
    expect(wrongParts({ ...row, amount: "", last: 123456 as EuroCents }).amount).toBe(false);
  });
  it("uses exact Italian cents and no fabricated bank evidence", () => {
    const result = prepareManualStatement([row]);
    expect(result.ok && result.statement.fundsSubtotal).toBe(1000025);
    expect(result.ok && result.statement.total).toBe(null);
  });
  it("rejects blanks, foreign decimals, negatives, invalid identifiers and duplicate identities", () => {
    for (const amount of ["", "100.25", "-10,00"]) expect(prepareManualStatement([{ ...row, amount }]).ok).toBe(false);
    expect(prepareManualStatement([{ ...row, isin: "IE0004445016" }]).ok).toBe(false);
    expect(prepareManualStatement([row, { ...row, isin: "ie0004445015" }]).ok).toBe(false);
  });
  it("keeps explicit zero distinct from missing and catches total overflow", () => {
    expect(prepareManualStatement([])).toMatchObject({ ok: true, statement: { fundsSubtotal: 0, funds: [] } });
    expect(prepareManualStatement([{ ...row, amount: "0" }]).ok).toBe(true);
    expect(prepareManualStatement([{ ...row, amount: "90071992547409,92" }]).ok).toBe(false);
  });
  it("refuses a total that exceeds the supported amount although every fund is valid alone", () => {
    const largest = { ...row, amount: "90071992547409,91" };
    expect(prepareManualStatement([largest]).ok).toBe(true);
    expect(prepareManualStatement([largest, { ...row, isin: "US0378331005", amount: "0,02" }])).toEqual({
      ok: false,
      errors: ["The total exceeds the supported amount."],
    });
  });
  it("takes the last statement's value for a blank known fund, and says which funds it did that for", () => {
    const known = { ...row, amount: "", last: 123456 as EuroCents };
    const result = prepareManualStatement([known, { ...row, isin: "US0378331005", amount: "50,00" }]);
    expect(result.ok && result.statement.funds.map((fund) => fund.marketValue)).toEqual([123456, 5000]);
    expect(result.ok && result.carried).toEqual(["IE0004445015"]);
    expect(result.ok && result.statement.fundsSubtotal).toBe(128456);
  });
  it("keeps a typed value and an explicit zero as typed, and a blank elsewhere an error", () => {
    const known = { ...row, last: 123456 as EuroCents };
    const typed = prepareManualStatement([{ ...known, amount: "10,00" }]);
    expect(typed.ok && typed.statement.funds[0]?.marketValue).toBe(1000);
    expect(typed.ok && typed.carried).toEqual([]);
    const zero = prepareManualStatement([{ ...known, amount: "0" }]);
    expect(zero.ok && zero.statement.funds[0]?.marketValue).toBe(0);
    expect(prepareManualStatement([{ ...row, amount: "  " }]).ok).toBe(false);
    expect(prepareManualStatement([{ ...known, amount: "abc" }]).ok).toBe(false);
  });
});

const opening: PlanRow = {
  isin: "IE0004445015",
  name: "Synthetic Balanced Fund",
  value: euros(1000),
  detected: "Opening",
  priorNetInvested: ZERO_CENTS,
};

describe("an amount left empty", () => {
  it("means nothing: an empty starting balance records zero without an error", () => {
    const built = build([opening], { [opening.isin]: BLANK }, "");
    expect(built.errors).toEqual({});
    expect(built.commands).toHaveLength(1);
    expect(built.commands[0]).toMatchObject({ action: "Start", openingNetInvested: ZERO_CENTS });
  });

  it("still refuses something typed that cannot be read", () => {
    const built = build([opening], { [opening.isin]: { ...BLANK, opening: "abc" } }, "");
    expect(built.commands).toHaveLength(0);
    expect(built.errors[opening.isin]).toContain("cannot be read");
  });

  it("reads a typed amount as typed", () => {
    const built = build([opening], { [opening.isin]: { ...BLANK, opening: "900,50" } }, "");
    expect(built.commands[0]).toMatchObject({ openingNetInvested: euros(900.5) });
  });
});
