import { describe, expect, it } from "vitest";
import type { PlanRow } from "../../../../../core/statements/import-plan";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { type EuroCents, ZERO_CENTS } from "../../../../../core/values/money";
import { euros } from "../../../../../../tests/fixtures/ledger-builders";
import { BLANK, build } from "../cash-answers";
import { buildManualSheet } from "../../../../../adapters/fideuram/fideuram-manual-sheet";
import { interpretStatement } from "../../../app/session/interpret-statement";
import { parseStoredSheet, toStoredSheet } from "../../../../../core/statements/raw-sheet";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { nameFundId } from "../../../../../core/values/isin";
import {
  lastPositions,
  manualSource,
  priceJumps,
  priceJumpText,
  prepareManualStatement,
  wrongParts,
} from "./manual-statement";
import { plainDecimal } from "../shares/italian-decimal";
const row = { name: "Synthetic fund", isin: "IE0004445015", amount: "10.000,25" };
describe("manual statement validation", () => {
  it("says which part of a fund is wrong, and takes a blank known value as unchanged", () => {
    expect(wrongParts(row)).toEqual({ name: false, isin: false, amount: false, shares: false, cost: false });
    expect(wrongParts({ name: " ", isin: "IE0004445016", amount: "-1,00" })).toEqual({
      name: true,
      isin: true,
      amount: true,
      shares: false,
      cost: false,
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

describe("a typed statement and an imported one are two ways to one result", () => {
  const typed = [
    { name: "Synthetic fund", isin: "IE0004445015", amount: "10.000,25", shares: "1.234,5678", cost: "7,5" },
    { name: "Other fund", isin: "XSDEMOEQ0008", amount: "500,00" },
  ];
  const date = "2026-12-01" as IsoDate;

  it("reads Italian shares and cost as exact plain decimals, and refuses what is not above zero", () => {
    expect(plainDecimal("1.234,5678")).toBe("1234.5678");
    expect(plainDecimal("12,5")).toBe("12.5");
    expect(plainDecimal("7")).toBe("7");
    for (const bad of ["0", "0,00", "-3", "1.2", "1,2,3", "abc", ""]) expect(plainDecimal(bad)).toBeNull();
    expect(wrongParts({ ...row, shares: "abc" }).shares).toBe(true);
    expect(wrongParts({ ...row, shares: "", cost: "" })).toMatchObject({ shares: false, cost: false });
    expect(prepareManualStatement([{ ...row, cost: "-1" }]).ok).toBe(false);
  });

  it("saves a source that the bank-file reader reads back as the same funds, total and shares", () => {
    const source = manualSource(typed, date, buildManualSheet);
    const prepared = prepareManualStatement(typed);
    expect(source).not.toBeNull();
    expect(prepared.ok).toBe(true);
    if (source === null || !prepared.ok) return;
    const read = interpretStatement(source.sheet);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.statement.funds).toEqual(prepared.statement.funds);
    expect(read.statement.fundsSubtotal).toBe(prepared.statement.fundsSubtotal);
    // Only the fund that was given shares has units, exactly as a file without a quantity would give none.
    expect(read.units).toEqual({ IE0004445015: "1234.5678" });
  });

  it("survives being stored and read back, as every imported sheet does", () => {
    const source = manualSource(typed, date, buildManualSheet);
    expect(source).not.toBeNull();
    if (source === null) return;
    const stored = parseStoredSheet(JSON.parse(JSON.stringify(toStoredSheet(source.sheet))));
    expect(stored).toEqual(source.sheet);
    expect(source.sheetName).toBe("Manual 2026-12-01");
  });

  it("saves the shares the review settled on, none for a fund worth nothing, and no source when the entry is wrong", () => {
    const units = (amount: string) => {
      const rows = [{ ...row, amount, last: 100 as EuroCents }];
      const source = manualSource(rows, date, buildManualSheet, { [row.isin]: { shares: "12,5", cost: "45,67" } });
      const read = source === null ? null : interpretStatement(source.sheet);
      return read?.ok === true ? { units: read.units, costs: read.costs } : null;
    };
    expect(units("")).toEqual({ units: { [row.isin]: "12.5" }, costs: { [row.isin]: "45.67" } });
    expect(units("0")).toEqual({ units: {}, costs: {} });
    expect(manualSource([{ ...row, amount: "" }], date, buildManualSheet)).toBeNull();
  });
});

describe("a typed share count that makes the price jump", () => {
  // Synthetic: on 31 Jan the fund was worth 10.000,00 for 1.000 units, so one share cost 10,00.
  const ledger = {
    snapshots: [{ date: "2026-01-31", holdings: { [row.isin]: { value: 1000000 as EuroCents } } }],
  } as unknown as LedgerState;
  const units = [{ date: "2026-01-31" as IsoDate, units: { [row.isin]: "1000" } }];
  const typed = (amount: string, shares: string | undefined) => ({
    ...row,
    amount,
    ...(shares === undefined ? {} : { shares }),
  });
  const check = (rows: ReturnType<typeof typed>[], date = "2026-02-28" as IsoDate) =>
    priceJumps(rows, date, ledger, units);

  it("stays quiet for an ordinary move", () => {
    expect(check([typed("10.500,00", "1.000")])).toEqual([]);
  });
  it("flags a share count that is ten times too small or too large", () => {
    expect(check([typed("10.500,00", "100")])).toEqual([{ name: row.name, before: 10, now: 105 }]);
    expect(check([typed("10.500,00", "10.000")])).toHaveLength(1);
  });
  it("words the jump with both prices", () => {
    const [jump] = check([typed("10.500,00", "100")]);
    expect(jump && priceJumpText(jump)).toBe(
      "Synthetic fund: one share moves from 10,00€ to 105,00€. Check the number of shares.",
    );
  });
  it("compares only what can be compared", () => {
    expect(check([typed("10.500,00", undefined)])).toEqual([]);
    expect(check([typed("10.500,00", "100")], "2026-01-31" as IsoDate)).toEqual([]);
    expect(priceJumps([typed("10.500,00", "100")], "2026-02-28" as IsoDate, ledger, [])).toEqual([]);
    expect(check([{ ...typed("10.500,00", "100"), isin: "IE0004445016" }])).toEqual([]);
  });
});

describe("the share count of the last statement", () => {
  const holdings = { [row.isin]: { value: 1000000 as EuroCents } };
  const ledger = {
    snapshots: [
      { date: "2025-12-31", holdings },
      { date: "2026-01-31", holdings },
    ],
  } as unknown as LedgerState;
  const on = (date: string, units: string, cost?: string) => [
    {
      date: date as IsoDate,
      units: { [row.isin]: units },
      ...(cost === undefined ? {} : { costs: { [row.isin]: cost } }),
    },
  ];
  it("is given as a person types it, with its cost, so both read back as the same numbers", () => {
    const last = lastPositions(ledger, on("2026-01-31", "1245.318", "45.67"))[row.isin];
    expect(last).toEqual({ shares: "1245,318", cost: "45,67" });
    expect(plainDecimal(last?.shares ?? "")).toBe("1245.318");
  });
  it("is not taken from an older statement, for another fund, or when it is not a count above zero", () => {
    expect(lastPositions(ledger, on("2025-12-31", "12"))).toEqual({});
    expect(lastPositions(ledger, on("2026-01-31", "12"))["IE0004445016"]).toBeUndefined();
    expect(lastPositions(ledger, on("2026-01-31", "0"))[row.isin]).toEqual({ shares: null, cost: null });
    expect(lastPositions(ledger, [])).toEqual({});
  });
});
describe("a fund typed without an ISIN", () => {
  const nameless = { name: "Synthetic pension", isin: "", amount: "100,00" };

  it("is accepted and known by its name, once per statement", () => {
    expect(wrongParts(nameless).isin).toBe(false);
    const result = prepareManualStatement([nameless, row]);
    expect(result.ok && result.statement.funds.map((fund) => fund.isin)).toEqual([nameFundId(nameless.name), row.isin]);
    expect(prepareManualStatement([nameless, { ...nameless, name: "synthetic PENSION" }]).ok).toBe(false);
  });

  it("is read back from its saved sheet with the same identity, also when its shown name was changed", () => {
    for (const fund of [nameless, { ...nameless, name: "Renamed", isin: nameFundId("As first given") }]) {
      const source = manualSource([fund], "2026-01-31" as IsoDate, buildManualSheet);
      const sheet = source === null ? null : parseStoredSheet(toStoredSheet(source.sheet));
      const read = sheet === null ? null : interpretStatement(sheet);
      expect(read?.ok && read.statement.funds.map((entry) => entry.isin)).toEqual([
        fund.isin === "" ? nameFundId(fund.name) : fund.isin,
      ]);
    }
  });
});
