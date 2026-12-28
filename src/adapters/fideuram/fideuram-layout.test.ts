import { describe, expect, it } from "vitest";
import { decimalToString } from "../../core/values/decimal";
import {
  COL,
  FORMULA,
  ISIN_A,
  ISIN_B,
  ROW,
  number,
  syntheticSheet,
  syntheticSheetWithFogli,
  text,
  withCell,
  withRowsBefore,
  withoutRow,
} from "../../../tests/fixtures/synthetic-fideuram-sheet";
import { interpretFideuramSheet } from "./fideuram-layout";
import { nameFundId } from "../../core/values/isin";
import type { RawSheet } from "../../core/statements/raw-sheet";

function interpretOk(sheet: RawSheet) {
  const result = interpretFideuramSheet(sheet);
  if (!result.ok) throw new Error(`expected success, got ${JSON.stringify(result.issues)}`);
  return result.statement;
}

function quantityOf(statement: ReturnType<typeof interpretOk>, index: number): string | null {
  const quantity = statement.funds[index]?.quantity;
  return quantity ? decimalToString(quantity) : null;
}

function interpretFailure(sheet: RawSheet) {
  const result = interpretFideuramSheet(sheet);
  if (result.ok) throw new Error("expected failure");
  return result.issues;
}

describe("a clean sheet in the bank's own form", () => {
  it("is read without any adjustment", () => {
    const statement = interpretOk(syntheticSheet());
    expect(statement.adjustments).toEqual([]);
    expect(statement.funds.map((fund) => [fund.isin, fund.marketValue, fund.priceCurrency])).toEqual([
      [ISIN_A, 125000, "EUR"],
      [ISIN_B, 160000, "USD"],
    ]);
    expect(statement.fundsSubtotal).toBe(285000);
    expect(statement.total).toBe(335000);
    expect(statement.categories).toEqual([
      { label: "Fondi", subtotal: 285000, tracked: true, known: true },
      { label: "Conti correnti", subtotal: 50000, tracked: false, known: true },
    ]);
  });

  it("keeps exact quantities, prices and rates", () => {
    const [euro, dollar] = interpretOk(syntheticSheet()).funds;
    expect(euro?.price ? decimalToString(euro.price) : null).toBe("12.500");
    expect(dollar?.exchangeRate ? decimalToString(dollar.exchangeRate) : null).toBe("1.250");
    expect(euro?.exchangeRate).toBeNull();
  });
});

describe("re-saved variants are accepted only when they reconcile, and are reported", () => {
  it("reads a quantity stored as a time duration", () => {
    const sheet = withCell(syntheticSheet(), ROW.productA, COL.G, number("4.166666666666667", "[h].mm.ss"));
    const statement = interpretOk(sheet);
    expect(quantityOf(statement, 0)).toBe("100.000");
    expect(statement.adjustments).toEqual([{ cell: "M5", message: "quantity stored as a time duration" }]);
  });

  it("reads a dollar fund's duration quantity using the exchange rate", () => {
    const sheet = withCell(syntheticSheet(), ROW.productB, COL.G, number("2.0833333333333335", "[h].mm.ss"));
    expect(quantityOf(interpretOk(sheet), 1)).toBe("50.000");
  });

  it("reads prices and rates stored as plain numbers, inferring the currency from the rate", () => {
    let sheet = withCell(syntheticSheet(), ROW.productA, COL.H, number("12.5"));
    sheet = withCell(sheet, ROW.productB, COL.H, number("40"));
    sheet = withCell(sheet, ROW.productB, COL.I, number("1.25"));
    const statement = interpretOk(sheet);
    expect(statement.funds.map((fund) => fund.priceCurrency)).toEqual(["EUR", "OTHER"]);
    expect(statement.adjustments.map((entry) => entry.message)).toEqual([
      "price stored as a number",
      "price stored as a number",
      "exchange rate stored as a number",
    ]);
  });

  it("reads a US-notation market value stored as text", () => {
    const sheet = withCell(syntheticSheet(), ROW.productA, COL.M, text("1,250.00"));
    const statement = interpretOk(sheet);
    expect(statement.funds[0]?.marketValue).toBe(125000);
    expect(statement.adjustments).toEqual([{ cell: "M5", message: "amount stored as text in US notation" }]);
  });

  it("reads a subscription date stored as a spreadsheet number", () => {
    const sheet = withCell(syntheticSheet(), ROW.contractA, COL.F, number("45689"));
    expect(interpretOk(sheet).adjustments).toEqual([{ cell: "F4", message: "date stored as a number" }]);
  });

  it("accepts a file with no grand total line and says so", () => {
    const statement = interpretOk(withoutRow(syntheticSheet(), ROW.total));
    expect(statement.total).toBeNull();
    expect(statement.adjustments).toEqual([{ cell: null, message: "the file has no grand total line" }]);
  });
});

describe("fields that are not used in results never block an import", () => {
  it("notes an unreadable risk figure and ignores it", () => {
    const statement = interpretOk(withCell(syntheticSheet(), ROW.productA, COL.L, text("abc")));
    expect(statement.adjustments).toEqual([{ cell: "L5", message: "the risk figure cannot be read and is ignored" }]);
  });

  it("gives the cost of a dollar fund in euros at the rate it was bought at, and none without that rate", () => {
    const dollars = withCell(syntheticSheet(), ROW.productB, COL.J, text("30,0000$ "));
    const costOf = (sheet: typeof dollars) => interpretOk(sheet).funds[1]?.costInEuros;
    expect(costOf(withCell(dollars, ROW.productB, COL.K, text("1,2000 ")))).toEqual({
      units: BigInt(25_000_000),
      scale: 6,
    });
    expect(costOf(withCell(dollars, ROW.productB, COL.K, undefined))).toBeNull();
  });

  it("notes a subscription date or an average cost it cannot read and ignores it", () => {
    const dated = interpretOk(withCell(syntheticSheet(), ROW.contractA, COL.F, text("31/02/2025")));
    expect(dated.adjustments).toEqual([{ cell: "F4", message: "the subscription date cannot be read and is ignored" }]);
    const cost = interpretOk(withCell(syntheticSheet(), ROW.productA, COL.J, text("#REF!")));
    expect(cost.adjustments.map((entry) => entry.message)).toEqual([
      "the average cost of Example Fund A Acc EUR cannot be read and is ignored",
    ]);
  });

  it("says when a fund has no number of shares, or no price to check them against", () => {
    const notes = (column: number) =>
      interpretOk(withCell(syntheticSheet(), ROW.productA, column, undefined)).adjustments;
    expect(notes(COL.G)).toEqual([{ cell: "G5", message: "Example Fund A Acc EUR has no number of shares" }]);
    expect(notes(COL.H)).toEqual([
      { cell: "H5", message: "Example Fund A Acc EUR has no price, so its number of shares was not checked" },
    ]);
  });

  it("reads past marks nobody can see", () => {
    const sheet = withCell(syntheticSheet(), ROW.productA, COL.B, text("Example\u200b Fund A Acc EUR\u200e"));
    expect(interpretOk(sheet)).toEqual(interpretOk(syntheticSheet()));
  });

  it("notes a contract and product that disagree on risk", () => {
    const statement = interpretOk(withCell(syntheticSheet(), ROW.productA, COL.L, number("0.5")));
    expect(statement.adjustments).toEqual([
      { cell: "L4", message: "the contract and its product show different risk figures (risk is not used)" },
    ]);
  });

  it("accepts a grand total stored as a number and says so", () => {
    const statement = interpretOk(withCell(syntheticSheet(), ROW.total, COL.M, number("3350")));
    expect(statement.total).toBe(335000);
    expect(statement.adjustments).toEqual([{ cell: "M10", message: "amount stored as a number" }]);
  });

  it("accepts an untracked category without a subtotal and skips the total check", () => {
    const sheet = withCell(syntheticSheet(), ROW.accountCategory, COL.M, undefined);
    const statement = interpretOk(sheet);
    expect(statement.categories[1]).toEqual({ label: "Conti correnti", subtotal: null, tracked: false, known: true });
    expect(statement.adjustments.map((entry) => entry.message)).toEqual([
      "Conti correnti shows no readable subtotal",
      "the grand total was not checked because a category has no subtotal",
    ]);
  });

  it("accepts a grand total line that has no value", () => {
    const statement = interpretOk(withCell(syntheticSheet(), ROW.total, COL.M, undefined));
    expect(statement.total).toBeNull();
    expect(statement.adjustments).toEqual([
      { cell: "M10", message: "the grand total line has no value" },
      { cell: null, message: "the file has no grand total line" },
    ]);
  });
});

describe("categories other than funds", () => {
  it("are reconciled and listed as not tracked, without reading their products", () => {
    const sheet = withRowsBefore(syntheticSheet(), ROW.total, [
      { [COL.C]: text("  Shares"), [COL.M]: number("100") },
      {
        [COL.B]: text("EXAMPLE BROKER"),
        [COL.D]: text("000000CC000"),
        [COL.E]: text("EXAMPLE HOLDER"),
        [COL.F]: text("01/02/2025"),
        [COL.L]: text(" "),
        [COL.M]: number("100"),
      },
      { [COL.B]: text("Example Share"), [COL.E]: text("not an isin"), [COL.G]: number("1"), [COL.M]: number("100") },
    ]);
    const statement = interpretOk(withCell(sheet, ROW.total + 3, COL.M, text("3.450,00  € ")));
    expect(statement.categories.map((entry) => [entry.label, entry.tracked, entry.known])).toEqual([
      ["Fondi", true, true],
      ["Conti correnti", false, true],
      ["Shares", false, false],
    ]);
    expect(statement.funds).toHaveLength(2);
    expect(statement.total).toBe(345000);
  });
});

describe("the Fogli category (FD-036)", () => {
  it("counts its products as holdings and adds its subtotal to the funds, in the bank's own form", () => {
    const statement = interpretOk(syntheticSheetWithFogli());
    expect(statement.funds.map((fund) => [fund.isin, fund.marketValue])).toEqual([
      [ISIN_A, 125000],
      [ISIN_B, 160000],
      [nameFundId("Example Foglio 1"), 30073],
    ]);
    expect(statement.funds[2]).toMatchObject({
      quantity: null,
      price: null,
      exchangeRate: null,
      costInEuros: null,
    });
    expect(statement.fundsSubtotal).toBe(315073);
    expect(statement.total).toBe(365073);
    expect(statement.categories).toEqual([
      { label: "Fondi", subtotal: 285000, tracked: true, known: true },
      { label: "Fogli", subtotal: 30073, tracked: true, known: true },
      { label: "Conti correnti", subtotal: 50000, tracked: false, known: true },
    ]);
    expect(statement.adjustments).toEqual([]);
  });

  it("is refused when its subtotal is missing or its rows do not add up to it", () => {
    const sheet = syntheticSheetWithFogli();
    const subtotalRow = ROW.accountCategory;
    expect(interpretFailure(withCell(sheet, subtotalRow, COL.M, undefined))).toContainEqual(
      expect.objectContaining({
        code: "missing-value",
        message: "The Fogli subtotal is missing.",
      }),
    );
    expect(interpretFailure(withCell(sheet, subtotalRow, COL.M, number("300.74")))).toContainEqual(
      expect.objectContaining({ code: "does-not-reconcile", cell: "M8" }),
    );
    expect(interpretFailure(withCell(sheet, subtotalRow + 2, COL.M, number("300.72")))).toContainEqual(
      expect.objectContaining({ code: "does-not-reconcile", cell: "M9" }),
    );
  });

  it("is enough on its own, for a portfolio that holds no funds", () => {
    let sheet = syntheticSheetWithFogli();
    for (let row: number = ROW.productB; row >= ROW.fundsCategory; row--) sheet = withoutRow(sheet, row);
    const statement = interpretOk(withoutRow(sheet, sheet.rows.length - 1));
    expect(statement.funds.map((fund) => fund.name)).toEqual(["Example Foglio 1"]);
    expect(statement.fundsSubtotal).toBe(30073);
  });
});

describe("files that must be rejected", () => {
  it("tells another sheet from the bank's own with its titles changed", () => {
    const codes = (sheet: RawSheet) => interpretFailure(sheet).map(({ code, cell }) => [code, cell]);
    const renamed = withCell(syntheticSheet(), ROW.header, COL.H, text("Price"));
    expect(codes(renamed)).toEqual([["layout-changed", "H2"]]);
    expect(interpretFailure(renamed)[0]?.message).toBe('The title of this column should be "Prezzo".');
    const moved = { ...syntheticSheet(), rows: syntheticSheet().rows.map((row) => row.toSpliced(COL.D, 1)) };
    expect(codes(moved)).toEqual([["layout-changed", "B2"]]);
    expect(codes(withoutRow(syntheticSheet(), ROW.header))).toEqual([["layout-not-found", null]]);
  });

  it("names the cell with a formula once, without the problems that follow from it", () => {
    for (const row of [ROW.fundsCategory, ROW.contractA, ROW.productA])
      expect(interpretFailure(withCell(syntheticSheet(), row, COL.M, FORMULA)).map((issue) => issue.code)).toEqual([
        "formula-cell",
      ]);
  });

  it("rejects a wrong ISIN check digit", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.productA, COL.E, text("US0378331006")));
    expect(issues).toContainEqual(expect.objectContaining({ code: "invalid-identifier", cell: "E5" }));
  });

  it("rejects a duplicate ISIN", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.productB, COL.E, text(ISIN_A)));
    expect(issues).toContainEqual(expect.objectContaining({ code: "duplicate-identifier", cell: "E7" }));
  });

  it("rejects a formula cell", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.productA, COL.H, FORMULA));
    expect(issues).toContainEqual(expect.objectContaining({ code: "formula-cell", cell: "H5" }));
  });

  it("rejects a subtotal that the contracts do not add up to", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.fundsCategory, COL.M, number("2851")));
    expect(issues).toContainEqual(expect.objectContaining({ code: "does-not-reconcile", cell: "M3" }));
  });

  it("rejects a grand total that the categories do not add up to", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.total, COL.M, text("3.351,00  € ")));
    expect(issues).toContainEqual(expect.objectContaining({ code: "does-not-reconcile", cell: null }));
  });

  it("rejects a contract whose value differs from its product", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.contractA, COL.M, number("1251")));
    expect(issues).toContainEqual(expect.objectContaining({ code: "does-not-reconcile", cell: "M4" }));
  });

  it("rejects a market value that quantity x price does not support", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.productA, COL.G, number("105")));
    expect(issues).toContainEqual(expect.objectContaining({ code: "does-not-reconcile", cell: "M5" }));
  });

  it("rejects a dollar price with no exchange rate", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.productB, COL.I, undefined));
    expect(issues).toContainEqual(expect.objectContaining({ code: "currency-mismatch", cell: "M7" }));
  });

  it("rejects an unknown currency symbol", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.productA, COL.H, text("12,500£ ")));
    expect(issues).toContainEqual(expect.objectContaining({ code: "unreadable-value", cell: "H5" }));
  });

  it("rejects a product name that a spreadsheet would read as a formula", () => {
    const issues = interpretFailure(withCell(syntheticSheet(), ROW.productA, COL.B, text("=cmd")));
    expect(issues).toContainEqual(expect.objectContaining({ code: "unreadable-value", cell: "B5" }));
  });
});

describe("a product row without an ISIN", () => {
  it("is read, known by its name, and said so in the review", () => {
    const statement = interpretOk(withCell(syntheticSheet(), ROW.productA, COL.E, undefined));
    expect(statement.funds[0]?.isin).toBe(nameFundId(statement.funds[0]?.name ?? ""));
    expect(statement.adjustments.map((entry) => entry.message)).toEqual([
      `${statement.funds[0]?.name ?? ""} has no ISIN, so it is matched by its name`,
    ]);
  });
});

describe("the same figure written by another program", () => {
  it("reads the same number of shares with the dust of a stored number on it", () => {
    const clean = interpretOk(syntheticSheet());
    const dusty = interpretOk(withCell(syntheticSheet(), ROW.productA, COL.G, number("100.00000000000001")));
    expect(clean.funds[0]?.quantity).not.toBeNull();
    expect(quantityOf(dusty, 0)).toBe("100");
    expect(dusty.adjustments).toEqual([]);
  });

  it("reads numbers written with an exponent", () => {
    let sheet = withCell(syntheticSheet(), ROW.productA, COL.G, number("1.0E2"));
    sheet = withCell(sheet, ROW.productA, COL.M, number("1.25E3"));
    const statement = interpretOk(sheet);
    expect(quantityOf(statement, 0)).toBe("100");
    expect(statement.funds[0]?.marketValue).toBe(125000);
  });

  describe("an average cost that can mean two things", () => {
    const costOf = (price: string | undefined, cost: string, shares = true) => {
      let sheet = withCell(syntheticSheet(), ROW.productA, COL.J, text(cost));
      if (price !== undefined) sheet = withCell(sheet, ROW.productA, COL.H, text(price));
      if (!shares) sheet = withCell(sheet, ROW.productA, COL.G, undefined);
      const { funds, adjustments } = interpretOk(sheet);
      const value = funds[0]?.costInEuros;
      return { cost: value == null ? null : decimalToString(value), notes: adjustments.map((entry) => entry.message) };
    };
    it("is read the way the price of the same fund is written", () => {
      expect(costOf("12,500\u20ac ", "1,234\u20ac ").cost).toBe("1.234");
      expect(costOf("12.500\u20ac", "1.234\u20ac").cost).toBe("1.234");
      expect(costOf("12.500\u20ac", "1,234\u20ac").cost).toBe("1234");
      expect(costOf("12,500\u20ac ", "1.234\u20ac").cost).toBe("1234");
    });
    it("is left out and said when nothing shows which it is", () => {
      const { cost, notes } = costOf("12,500\u20ac ", "1,234\u20ac ", false);
      expect(cost).toBeNull();
      expect(notes).toContain("the average cost of Example Fund A Acc EUR can be read in two ways and is ignored");
    });
    it("is no question in the bank's own four decimals", () => {
      expect(costOf("12,500\u20ac ", "1,2345\u20ac ", false).cost).toBe("1.2345");
    });
  });
});
