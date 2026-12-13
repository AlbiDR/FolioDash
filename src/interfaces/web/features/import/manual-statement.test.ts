import { describe, expect, it } from "vitest";
import type { EuroCents } from "../../../../core/values/money";
import { prepareManualStatement } from "./manual-statement";
const row = { name: "Synthetic fund", isin: "IE0004445015", amount: "10.000,25" };
describe("manual statement validation", () => {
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
