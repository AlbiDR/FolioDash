import { type Decimal, dividedBy } from "../../core/values/decimal";
import { fundIdFor, shownIsin } from "../../core/values/isin";
import { isSafeFundName } from "../../core/portfolio/ledger";
import type { EuroCents } from "../../core/values/money";
import { findHeader, headerIssues, withoutInvisibleMarks } from "./fideuram-header";
import { type RawSheet, cellAt, cellRef } from "../../core/statements/raw-sheet";
import {
  type Currency,
  type FundValues,
  type ReadResult,
  isMissing,
  readCost,
  readDate,
  readMoney,
  readPrice,
  readQuantity,
  readRate,
  readRisk,
  resolveFundValues,
} from "./fideuram-values";
import {
  type AddIssue,
  type CategoryState,
  type ContractSummary,
  type Issue,
  COLUMN,
  checkCategory,
  figuresOf,
  sumOf,
} from "./fideuram-reconcile";

const LAST_COLUMN = COLUMN.M;

const TOTAL_LABEL = "totale visualizzato";
const FOGLI_LABEL = "fogli";
/** The categories whose products are holdings: funds, and Fideuram's "Fogli" (FD-036). */
const HOLDINGS_LABELS: ReadonlySet<string> = new Set(["fondi", FOGLI_LABEL]);
/** The categories left out on purpose: cash is not a holding (IMP-6). */
const CASH_LABELS: ReadonlySet<string> = new Set(["conti correnti"]);

export interface FundPosition {
  readonly isin: string;
  readonly name: string;
  readonly marketValue: EuroCents;
  readonly quantity: Decimal | null;
  readonly price: Decimal | null;
  readonly priceCurrency: Currency | null;
  readonly exchangeRate: Decimal | null;
  /**
   * The average cost of one unit in euros: as the file gives it, or, for a fund bought in another currency, at the exchange
   * rate the file says it was bought at. Null where the file gives neither.
   */
  readonly costInEuros: Decimal | null;
}

export interface CategorySummary {
  readonly label: string;
  /** Null only for a category that is not tracked and shows no readable subtotal. */
  readonly subtotal: EuroCents | null;
  /** False for categories this version reads for reconciliation only. */
  readonly tracked: boolean;
  /** False for a category FolioDash has no rule for, so a person must say it may be left out (FD-037). */
  readonly known: boolean;
}

export interface Adjustment {
  readonly cell: string | null;
  readonly message: string;
}

export interface CandidateStatement {
  readonly funds: readonly FundPosition[];
  /** The sum of the subtotals of every tracked category. */
  readonly fundsSubtotal: EuroCents;
  readonly categories: readonly CategorySummary[];
  /** The bank's grand total, or null when the file has no total line. */
  readonly total: EuroCents | null;
  /** Every reading that differs from the bank's own form. Shown in the review, never silent. */
  readonly adjustments: readonly Adjustment[];
}

export type InterpretResult =
  | { readonly ok: true; readonly statement: CandidateStatement }
  | { readonly ok: false; readonly issues: readonly Issue[] };

function textOf(sheet: RawSheet, row: number, column: number): string {
  const cell = cellAt(sheet, row, column);
  return cell?.kind === "text" ? cell.text.trim() : "";
}

function present(sheet: RawSheet, row: number, column: number): boolean {
  return !isMissing(cellAt(sheet, row, column));
}

function isBlankRow(sheet: RawSheet, row: number): boolean {
  for (let column = 0; column <= LAST_COLUMN; column++) {
    if (present(sheet, row, column) || cellAt(sheet, row, column)?.kind === "formula") return false;
  }
  return true;
}

/**
 * An aid for typing the next statement, so a cost that cannot be read plainly is left out and never refuses the file.
 * `unreadable` when something stands there and says nothing, `unclear` when it says one of two things. The price has
 * shown how it reads once the shares were there to check it with.
 */
function costInEuros(
  sheet: RawSheet,
  row: number,
  { quantity, currency: fundCurrency }: FundValues,
): Decimal | "unreadable" | "unclear" | null {
  const cost = readCost(cellAt(sheet, row, COLUMN.J), quantity === null ? undefined : cellAt(sheet, row, COLUMN.H));
  if (cost.status === "unreadable") return "unreadable";
  if (cost.status === "ok" && cost.candidates.length > 1) return "unclear";
  const reading = cost.status === "ok" && cost.candidates.length === 1 ? cost.candidates[0]?.value : undefined;
  if (reading === undefined) return null;
  const rate = readRate(cellAt(sheet, row, COLUMN.K));
  // A cost written without a symbol is in the currency of the fund's price.
  const inEuros = (reading.currency ?? fundCurrency ?? "EUR") === "EUR";
  if (rate.status === "missing") return inEuros ? reading.value : null;
  const boughtAt = rate.status === "ok" && rate.candidates.length === 1 ? rate.candidates[0]?.value : undefined;
  return inEuros || boughtAt === undefined ? null : dividedBy(reading.value, boughtAt);
}

/**
 * Reads a bank holdings sheet into a candidate statement.
 *
 * Rows are recognised by structure, never by position, so any number of
 * contracts, funds and categories is accepted. Funds and "Fogli" are tracked as
 * holdings; other categories are reconciled but not interpreted. Every reading
 * that differs from the bank's own form is reported as an adjustment, and every
 * check that fails is reported as an issue. Nothing is guessed.
 */
export function interpretFideuramSheet(written: RawSheet): InterpretResult {
  const sheet = withoutInvisibleMarks(written);
  const issues: Issue[] = [];
  const adjustments: Adjustment[] = [];
  const addIssue: AddIssue = (code, cell, message, figures) => {
    issues.push({ code, cell, message, ...(figures === undefined ? {} : { figures }) });
  };

  const header = findHeader(sheet);
  if (header === null) return { ok: false, issues: headerIssues(sheet) };

  /** Picks the single reading of a read result, recording any adjustment, or reports why not. */
  const pick = <T>(result: ReadResult<T>, row: number, column: number, label: string, required: boolean): T | null => {
    const ref = cellRef(row, column);
    if (result.status === "missing") {
      if (required) addIssue("missing-value", ref, `${label} is missing.`);
      return null;
    }
    if (result.status === "unreadable") {
      addIssue("unreadable-value", ref, `${label} cannot be read.`);
      return null;
    }
    const [first, ...others] = result.candidates;
    if (first === undefined) return null;
    if (others.length > 0) {
      addIssue("ambiguous-reading", ref, `${label} can be read in more than one way.`);
      return null;
    }
    if (first.adjustment !== null) adjustments.push({ cell: ref, message: first.adjustment });
    return first.value;
  };

  /** The risk figure is not used in results, so an unreadable one is noted and ignored, never fatal. */
  const lenientRisk = (row: number): Decimal | null => {
    const result = readRisk(cellAt(sheet, row, COLUMN.L));
    if (result.status === "unreadable") {
      adjustments.push({ cell: cellRef(row, COLUMN.L), message: "the risk figure cannot be read and is ignored" });
      return null;
    }
    if (result.status === "missing") return null;
    const [first, ...others] = result.candidates;
    if (first === undefined || others.length > 0) return null;
    if (first.adjustment !== null) adjustments.push({ cell: cellRef(row, COLUMN.L), message: first.adjustment });
    return first.value;
  };

  /** Nor is the subscription date: a wrong one is said, and what the fund is worth still counts. */
  const noteDate = (row: number): void => {
    const cell = cellRef(row, COLUMN.F);
    const result = readDate(cellAt(sheet, row, COLUMN.F), sheet.date1904);
    if (result.status === "unreadable")
      adjustments.push({ cell, message: "the subscription date cannot be read and is ignored" });
    const adjustment = result.status === "ok" ? result.candidates[0]?.adjustment : undefined;
    if (adjustment != null) adjustments.push({ cell, message: adjustment });
  };

  const categories: CategoryState[] = [];
  const openCategory = (row: number, label: string, subtotal: EuroCents | null, isTracked: boolean): CategoryState => {
    const category = { row, label, subtotal, tracked: isTracked, contracts: [], incomplete: false };
    categories.push(category);
    return category;
  };
  const funds: FundPosition[] = [];
  const seenIsins = new Set<string>();
  let current: CategoryState | null = null;
  let contract: ContractSummary | null = null;
  let total: EuroCents | null = null;

  for (let row = header + 1; row < sheet.rows.length; row++) {
    if (isBlankRow(sheet, row)) continue;

    let hasFormula = false;
    for (let column = 0; column <= LAST_COLUMN; column++) {
      if (cellAt(sheet, row, column)?.kind === "formula") {
        hasFormula = true;
        addIssue(
          "formula-cell",
          cellRef(row, column),
          "This cell holds a formula. The bank writes only values, so the file was changed.",
        );
      }
    }
    if (hasFormula) {
      if (present(sheet, row, COLUMN.C) && !present(sheet, row, COLUMN.B)) {
        const name = textOf(sheet, row, COLUMN.C);
        current = openCategory(row, name, null, HOLDINGS_LABELS.has(name.toLowerCase()));
        contract = null;
      } else if (present(sheet, row, COLUMN.B) && present(sheet, row, COLUMN.D)) {
        contract = null;
        if (current !== null) current.incomplete = true;
      } else if (contract !== null) contract.incomplete = true;
      continue;
    }

    const label = textOf(sheet, row, COLUMN.B);
    if (label.toLowerCase() === TOTAL_LABEL) {
      const totalRead = readMoney(cellAt(sheet, row, COLUMN.M), true);
      if (totalRead.status === "missing") {
        adjustments.push({ cell: cellRef(row, COLUMN.M), message: "the grand total line has no value" });
      } else {
        total = pick(totalRead, row, COLUMN.M, "The grand total", true);
      }
      break;
    }

    if (present(sheet, row, COLUMN.C) && !present(sheet, row, COLUMN.B)) {
      const name = textOf(sheet, row, COLUMN.C);
      const tracked = HOLDINGS_LABELS.has(name.toLowerCase());
      const subtotalRead = readMoney(cellAt(sheet, row, COLUMN.M), false);
      let subtotal: EuroCents | null;
      if (tracked) {
        subtotal = pick(subtotalRead, row, COLUMN.M, `The ${name} subtotal`, true);
      } else if (subtotalRead.status === "ok" && subtotalRead.candidates.length === 1) {
        subtotal = pick(subtotalRead, row, COLUMN.M, `The ${name} subtotal`, false);
      } else {
        subtotal = null;
        adjustments.push({ cell: cellRef(row, COLUMN.M), message: `${name} shows no readable subtotal` });
      }
      current = openCategory(row, name, subtotal, tracked);
      contract = null;
      continue;
    }

    if (current === null) {
      addIssue(
        "unsupported-structure",
        cellRef(row, COLUMN.B),
        "This row stands where the bank writes a category, such as Fondi.",
      );
      continue;
    }

    // Categories other than funds are reconciled through their subtotal only; their rows are not interpreted.
    if (!current.tracked) continue;

    if (present(sheet, row, COLUMN.B) && present(sheet, row, COLUMN.D)) {
      const value = pick(readMoney(cellAt(sheet, row, COLUMN.M), false), row, COLUMN.M, "The contract value", true);
      noteDate(row);
      const risk = lenientRisk(row);
      if (value === null) {
        contract = null;
        current.incomplete = true;
        continue;
      }
      contract = { incomplete: false, row, value, risk, products: [] };
      current.contracts.push(contract);
      continue;
    }

    if (
      present(sheet, row, COLUMN.B) &&
      !present(sheet, row, COLUMN.D) &&
      (present(sheet, row, COLUMN.E) || present(sheet, row, COLUMN.M))
    ) {
      if (contract === null) {
        // Under a contract that could not be read, that is what is wrong.
        if (current.incomplete) continue;
        addIssue("unsupported-structure", cellRef(row, COLUMN.B), "This fund has no contract above it.");
        continue;
      }
      const product = readProduct(sheet, row, pick, lenientRisk, addIssue, seenIsins);
      if (product === null) {
        contract.incomplete = true;
        continue;
      }
      if (funds.some((fund) => fund.name === product.fund.name))
        adjustments.push({ cell: cellRef(row, COLUMN.B), message: `two funds are called ${product.fund.name}` });
      funds.push(product.fund);
      // A Foglio never has an ISIN in the bank's own form, so only a fund without one is worth a note.
      const isinExpected = current.label.toLowerCase() !== FOGLI_LABEL;
      if (isinExpected && !present(sheet, row, COLUMN.E) && shownIsin(product.fund.isin) === null) {
        adjustments.push({
          cell: cellRef(row, COLUMN.E),
          message: `${product.fund.name} has no ISIN, so it is matched by its name`,
        });
      }
      const { quantity, price, name } = product.fund;
      if (quantity === null && (isinExpected || price !== null))
        adjustments.push({ cell: cellRef(row, COLUMN.G), message: `${name} has no number of shares` });
      if (quantity !== null && price === null)
        adjustments.push({
          cell: cellRef(row, COLUMN.H),
          message: `${name} has no price, so its number of shares was not checked`,
        });
      contract.products.push({ row, value: product.fund.marketValue, risk: product.risk });
      for (const message of product.adjustments) adjustments.push({ cell: cellRef(row, COLUMN.M), message });
      continue;
    }

    if (contract !== null) contract.incomplete = true;
    addIssue("unsupported-structure", cellRef(row, COLUMN.B), "This row is not one the bank writes.");
  }

  const summaries: CategorySummary[] = [];
  for (const category of categories) {
    const { label, subtotal, tracked } = category;
    summaries.push({ label, subtotal, tracked, known: tracked || CASH_LABELS.has(label.toLowerCase()) });
    checkCategory(category, addIssue, (cell, message) => adjustments.push({ cell, message }));
  }
  const tracked = categories.filter((category) => category.tracked);
  const holdingsTotal = sumOf(tracked.flatMap((category) => (category.subtotal === null ? [] : [category.subtotal])));
  if (tracked.length === 0) {
    addIssue("unsupported-layout", null, "This sheet lists no funds.");
  }
  if (total === null) {
    adjustments.push({ cell: null, message: "the file has no grand total line" });
  } else {
    const subtotals = summaries.map((entry) => entry.subtotal);
    if (subtotals.some((entry) => entry === null)) {
      adjustments.push({ cell: null, message: "the grand total was not checked because a category has no subtotal" });
    } else {
      const made = sumOf(subtotals as EuroCents[]);
      if (made !== total)
        addIssue("does-not-reconcile", null, "The subtotals do not add up to the grand total.", figuresOf(made, total));
    }
  }

  if (issues.length > 0 || tracked.length === 0 || holdingsTotal === null) return { ok: false, issues };
  return {
    ok: true,
    statement: {
      funds,
      fundsSubtotal: holdingsTotal,
      categories: summaries,
      total,
      adjustments,
    },
  };
}

type Pick = <T>(result: ReadResult<T>, row: number, column: number, label: string, required: boolean) => T | null;

function readProduct(
  sheet: RawSheet,
  row: number,
  pick: Pick,
  lenientRisk: (row: number) => Decimal | null,
  addIssue: AddIssue,
  seenIsins: Set<string>,
): { fund: FundPosition; risk: Decimal | null; adjustments: readonly string[] } | null {
  const name = textOf(sheet, row, COLUMN.B);
  if (!isSafeFundName(name)) {
    addIssue(
      "unreadable-value",
      cellRef(row, COLUMN.B),
      "The name of this fund is empty, too long or starts with a sign a name cannot start with.",
    );
    return null;
  }
  const rawIsin = cellAt(sheet, row, COLUMN.E);
  const isin = isMissing(rawIsin)
    ? fundIdFor("", name)
    : rawIsin?.kind === "text"
      ? fundIdFor(rawIsin.text, name)
      : null;
  if (isin === null) {
    addIssue(
      "invalid-identifier",
      cellRef(row, COLUMN.E),
      `The ISIN of ${name} is not valid. One of its letters or numbers is wrong.`,
    );
    return null;
  }
  if (seenIsins.has(isin)) {
    addIssue("duplicate-identifier", cellRef(row, COLUMN.E), `${name} is in this file twice.`);
    return null;
  }
  const marketValue = pick(readMoney(cellAt(sheet, row, COLUMN.M), false), row, COLUMN.M, `The value of ${name}`, true);
  if (marketValue === null) return null;

  const quantity = readQuantity(cellAt(sheet, row, COLUMN.G));
  const price = readPrice(cellAt(sheet, row, COLUMN.H));
  const rate = readRate(cellAt(sheet, row, COLUMN.I));
  for (const [result, column, label] of [
    [quantity, COLUMN.G, `The number of shares of ${name}`],
    [price, COLUMN.H, `The price of ${name}`],
    [rate, COLUMN.I, `The exchange rate of ${name}`],
  ] as const) {
    if (result.status === "unreadable") {
      addIssue("unreadable-value", cellRef(row, column), `${label} cannot be read.`);
      return null;
    }
  }
  const risk = lenientRisk(row);

  const outcome = resolveFundValues({ name, quantity, price, rate, marketValue });
  if (outcome.status === "failed") {
    addIssue(outcome.code, cellRef(row, COLUMN.M), outcome.message, figuresOf(outcome.made, marketValue));
    return null;
  }
  seenIsins.add(isin);
  const cost = costInEuros(sheet, row, outcome.values);
  return {
    fund: {
      isin,
      name,
      marketValue,
      quantity: outcome.values.quantity,
      price: outcome.values.price,
      priceCurrency: outcome.values.currency,
      exchangeRate: outcome.values.exchangeRate,
      costInEuros: typeof cost === "string" ? null : cost,
    },
    risk,
    adjustments: [
      ...outcome.values.adjustments,
      ...(cost === "unreadable" ? [`the average cost of ${name} cannot be read and is ignored`] : []),
      ...(cost === "unclear" ? [`the average cost of ${name} can be read in two ways and is ignored`] : []),
    ],
  };
}
