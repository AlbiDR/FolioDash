import {
  type Grid,
  type GridCell,
  bufferedGrid,
  dateCell,
  euroCell,
  plainCell,
  rawCell,
} from "../../applications/ledger/sheet-grid";
import { fundIdFor } from "../../core/values/isin";
import { type Decimal, decimalToNumber } from "../../core/values/decimal";
import type { RawCell, RawSheet } from "../../core/statements/raw-sheet";
import { FIDEURAM_HEADERS, findHeader, withoutInvisibleMarks } from "./fideuram-header";
import { type FundPosition, interpretFideuramSheet } from "./fideuram-layout";
import {
  type Currency,
  type ReadResult,
  readCost,
  readDate,
  readMoney,
  readPrice,
  readQuantity,
  readRate,
  readRisk,
} from "./fideuram-values";

const QUANTITY = "#,##0.000";
const RATE = "0.0000";
const PERCENT = "0.00%";

/** Column positions in the bank's holdings layout, zero-based (B = 1). */
const COLUMN = { B: 1, C: 2, E: 4, F: 5, G: 6, H: 7, I: 8, J: 9, K: 10, L: 11, M: 12 } as const;

/** Bank column widths in pixels, from column A (an empty margin) to N (an empty margin). */
const WIDTHS = [28, 240, 91, 150, 105, 127, 59, 66, 56, 134, 103, 84, 106];

/** The one reading of a cell, or null when it has none or more than one, in which case the cell is shown as the file wrote it. */
function only<T>(result: ReadResult<T>): T | null {
  if (result.status !== "ok" || result.candidates.length !== 1) return null;
  return result.candidates[0]?.value ?? null;
}

function priceCell(value: Decimal, currency: Currency | null, precision = 3): GridCell {
  const symbol = currency === "EUR" ? ' "€"' : currency === "USD" ? ' "$"' : "";
  return { value: decimalToNumber(value), format: `#,##0.${"0".repeat(precision)}${symbol}`, emphasis: null };
}

/**
 * One cell in its proper type. Where the statement as a whole was read successfully,
 * the quantity, price and rate shown for a fund are the ones that reading settled on,
 * so a month whose file stored a quantity as a time still shows the real quantity.
 */
function typed(
  cell: RawCell | undefined,
  column: number,
  date1904: boolean,
  position: FundPosition | undefined,
  /** The price of the same row, which can show how its average cost reads. */
  priceBeside: RawCell | undefined,
): GridCell | null {
  if (cell === undefined || cell.kind === "formula") return null;
  if (position !== undefined) {
    if (column === COLUMN.G && position.quantity !== null)
      return { value: decimalToNumber(position.quantity), format: QUANTITY, emphasis: null };
    if (column === COLUMN.H && position.price !== null) return priceCell(position.price, position.priceCurrency);
    if (column === COLUMN.I && position.exchangeRate !== null)
      return { value: decimalToNumber(position.exchangeRate), format: RATE, emphasis: null };
  }
  switch (column) {
    case COLUMN.F: {
      const date = only(readDate(cell, date1904));
      return date === null ? null : dateCell(date);
    }
    case COLUMN.G: {
      const quantity = only(readQuantity(cell));
      return quantity === null ? null : { value: decimalToNumber(quantity), format: QUANTITY, emphasis: null };
    }
    case COLUMN.H:
    case COLUMN.J: {
      const price = only(
        column === COLUMN.J
          ? readCost(cell, position === undefined || position.quantity === null ? undefined : priceBeside)
          : readPrice(cell),
      );
      // An average cost written without a symbol takes the currency of the fund's price.
      return price === null
        ? null
        : priceCell(price.value, price.currency ?? position?.priceCurrency ?? null, column === COLUMN.J ? 4 : 3);
    }
    case COLUMN.I:
    case COLUMN.K: {
      const rate = only(readRate(cell));
      return rate === null ? null : { value: decimalToNumber(rate), format: RATE, emphasis: null };
    }
    case COLUMN.L: {
      const risk = only(readRisk(cell));
      return risk === null ? null : { value: decimalToNumber(risk), format: PERCENT, emphasis: null };
    }
    case COLUMN.M: {
      const cents = only(readMoney(cell, false));
      return cents === null ? null : euroCell(cents);
    }
    default:
      return null;
  }
}

function isTotalRow(row: readonly (RawCell | undefined)[]): boolean {
  return row.some((cell) => cell?.kind === "text" && cell.text.trim().toLowerCase() === "totale visualizzato");
}

function isStrongRow(row: readonly (RawCell | undefined)[]): boolean {
  const category = row[COLUMN.C];
  if (category?.kind === "text" && category.text.trim() !== "") return true;
  return isTotalRow(row);
}

/**
 * The rows the tab shows: everything up to and including the bank's "Totale visualizzato" row. What the bank prints
 * below it (valuation notes, the "N.A." / "N.D." legend and similar) is not statement data and is not carried over.
 * When there is no total row after the header, nothing is cut.
 */
function statementRows(sheet: RawSheet, header: number | null): RawSheet["rows"] {
  if (header === null) return sheet.rows;
  const total = sheet.rows.findIndex((row, index) => index > header && isTotalRow(row));
  return total === -1 ? sheet.rows : sheet.rows.slice(0, total + 1);
}

/**
 * A Fideuram statement as a tidy tab: the same cells in the same places as the
 * bank file, but with every month typed alike (dates as dates, amounts, prices,
 * rates and risk as numbers with their own formats), the header and category rows
 * standing out, the bank's column widths, and one narrow empty margin around it.
 * A cell that cannot be read in exactly one way stays as the file wrote it. The
 * bank's notes below the total are left out, so the tab holds the statement only.
 * The exact statement is kept in the ledger; this tab is a view of it.
 */
export function presentStatement(written: RawSheet): Grid {
  const sheet = withoutInvisibleMarks(written);
  const header = findHeader(sheet);
  const read = interpretFideuramSheet(sheet);
  const positions = new Map((read.ok ? read.statement.funds : []).map((fund) => [fund.isin, fund] as const));
  const labels = new Map(FIDEURAM_HEADERS);
  const rows = statementRows(sheet, header).map((row, rowIndex) => {
    const strong = header !== null && rowIndex > header && isStrongRow(row);
    return Array.from({ length: Math.max(row.length, COLUMN.M + 1) }, (_, column): GridCell => {
      const raw = rawCell(row[column]);
      const value = typeof raw.value === "string" ? raw.value.replaceAll("\u00a0", " ").trim() : raw.value;
      const alignment = column === COLUMN.F ? "CENTER" : column >= COLUMN.G && column <= COLUMN.M ? "RIGHT" : "LEFT";
      const emphasis = header !== null && rowIndex === header ? "header" : strong ? "strong" : null;
      if (rowIndex === header) return { ...plainCell(labels.get(column) ?? value, "header"), alignment };
      const isin = rawCell(row[COLUMN.E]).value;
      const name = rawCell(row[COLUMN.B]).value;
      const id = typeof name === "string" && typeof isin === "string" ? fundIdFor(isin, name) : null;
      const position = id === null ? undefined : positions.get(id);
      const reading =
        header !== null && rowIndex > header
          ? typed(row[column], column, sheet.date1904, position, row[COLUMN.H])
          : null;
      const display = column < COLUMN.F && typeof value === "number" ? String(value) : value;
      return { ...(reading ?? plainCell(display)), emphasis: value === "" ? null : emphasis, alignment };
    });
  });
  return bufferedGrid(rows, WIDTHS);
}
