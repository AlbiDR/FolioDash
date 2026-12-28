import { type RawSheet, cellAt, cellRef } from "../../core/statements/raw-sheet";
import { COLUMN, type Issue } from "./fideuram-reconcile";
import { isMissing } from "./fideuram-values";

export const FIDEURAM_HEADERS: readonly (readonly [number, string])[] = [
  [COLUMN.B, "Categoria / Nome prodotto"],
  [COLUMN.D, "Numero contratto / conto"],
  [COLUMN.E, "Intestatari / ISIN"],
  [COLUMN.F, "Data di sottoscrizione"],
  [COLUMN.G, "Quantità"],
  [COLUMN.H, "Prezzo"],
  [COLUMN.I, "Cambio"],
  [COLUMN.J, "Prezzo medio di carico"],
  [COLUMN.K, "Cambio di carico"],
  [COLUMN.L, "Rischio (VaR)"],
  [COLUMN.M, "Controvalore (€)"],
];

/**
 * The sheet without the marks nobody can see (zero-width spaces, direction marks), which another program can leave in a
 * cell. They would make a fund's name another name and an amount unreadable, with nothing on screen to explain it.
 */
export function withoutInvisibleMarks(sheet: RawSheet): RawSheet {
  return {
    ...sheet,
    rows: sheet.rows.map((row) =>
      row.map((cell) => (cell?.kind === "text" ? { ...cell, text: cell.text.replace(/\p{Cf}/gu, "") } : cell)),
    ),
  };
}

/** A title as it is compared: capitals and spacing say nothing about what a column holds. */
const titleKey = (text: string): string => text.normalize("NFKC").replace(/\s+/gu, " ").trim().toLowerCase();

function titleAt(sheet: RawSheet, row: number, column: number): string {
  const cell = cellAt(sheet, row, column);
  return cell?.kind === "text" ? titleKey(cell.text) : "";
}

const wrongTitles = (sheet: RawSheet, row: number): readonly (readonly [number, string])[] =>
  FIDEURAM_HEADERS.filter(([column, label]) => titleAt(sheet, row, column) !== titleKey(label));

/** The row of the bank's column titles, each in its own column, or null. */
export function findHeader(sheet: RawSheet): number | null {
  const row = sheet.rows.findIndex(
    (_, index) => wrongTitles(sheet, index).length === 0 && isMissing(cellAt(sheet, index, COLUMN.C)),
  );
  return row === -1 ? null : row;
}

/** Why the bank's titles were not found: this is another sheet, or it is the bank's list with its titles changed. */
export function headerIssues(sheet: RawSheet): readonly Issue[] {
  const known = new Set(FIDEURAM_HEADERS.map(([, label]) => titleKey(label)));
  const titles = sheet.rows.map((row, at) => row.filter((_, column) => known.has(titleAt(sheet, at, column))).length);
  const most = Math.max(0, ...titles);
  // More than half of the bank's own titles in one row is the bank's list and no other.
  if (most * 2 <= FIDEURAM_HEADERS.length)
    return [{ code: "layout-not-found", cell: null, message: "This sheet is not a Fideuram list of holdings." }];
  const row = titles.indexOf(most);
  const wrong = wrongTitles(sheet, row);
  const [only, ...others] = wrong;
  if (only !== undefined && others.length === 0)
    return [
      {
        code: "layout-changed",
        cell: cellRef(row, only[0]),
        message: `The title of this column should be "${only[1]}".`,
      },
    ];
  return [
    {
      code: "layout-changed",
      cell: cellRef(row, COLUMN.B),
      message: "The columns of this list were moved, renamed or removed, so its figures cannot be told apart.",
    },
  ];
}
