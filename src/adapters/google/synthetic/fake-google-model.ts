/** A minimal URL reader, so this fixture needs no DOM or Node typings. */
export interface ParsedUrl {
  readonly pathname: string;
  query(name: string): string | null;
  queryAll(name: string): string[];
}

export function parseUrl(text: string): ParsedUrl {
  const withoutOrigin = text.replace(/^https?:\/\/[^/]+/u, "");
  const [pathname = "", search = ""] = withoutOrigin.split("?");
  const pairs = new Map(
    search
      .split("&")
      .filter((pair) => pair.length > 0)
      .map((pair) => {
        const [key = "", value = ""] = pair.split("=");
        return [decodeURIComponent(key), decodeURIComponent(value)] as const;
      }),
  );
  return {
    pathname,
    query: (name) => pairs.get(name) ?? null,
    queryAll: (name) =>
      search.split("&").flatMap((pair) => {
        const [key = "", value = ""] = pair.split("=");
        return decodeURIComponent(key) === name ? [decodeURIComponent(value)] : [];
      }),
  };
}

/** The tab named by a range such as 'Bank 2026-01-31'!A1 or _FolioDash ledger!A1:D, with its quotes removed. */
export function tabNameOf(range: string): string {
  const name = range.split("!")[0] ?? "";
  return name.startsWith("'") && name.endsWith("'") ? name.slice(1, -1).replace(/''/gu, "'") : name;
}

export const DRIVE_FOLDER = "application/vnd.google-apps.folder";
/** The tag the app puts on its own folder. */
export const FOLDER_TAG = { foliodash: "folder-v1" } as const;

export interface FakeFile {
  readonly id: string;
  name: string;
  appProperties: Record<string, string>;
  trashed: boolean;
  readonly createdTime: number;
  /** Drive folders are files too; a file made without a parent sits in My Drive. */
  mimeType?: string;
  parents?: string[];
}

export interface FakeTab {
  readonly id: number;
  hidden: boolean;
  tabColorStyle?: unknown;
  frozenRowCount?: number;
  hideGridlines?: boolean;
  rows: unknown[][];
  /** Grid size, as Google tracks it: values may only be written inside it. */
  rowCount: number;
  columnCount: number;
  /** The `userEnteredFormat` of each cell written by `updateCells`, by row then column. */
  formats: (Record<string, unknown> | null)[][];
  widths: Map<number, number>;
  developerMetadata: Record<string, unknown>[];
  /** What a person put on the tab that its values do not show. */
  note?: string;
  charts?: number;
}

export interface GridSize {
  rowCount?: number;
  columnCount?: number;
}

export function newTab(id: number, hidden: boolean, size: GridSize | undefined): FakeTab {
  return {
    id,
    hidden,
    rows: [],
    rowCount: size?.rowCount ?? 1000,
    columnCount: size?.columnCount ?? 26,
    formats: [],
    widths: new Map(),
    developerMetadata: [],
  };
}

/** A tab of its own, so that a change to one leaves the other as it was. */
export function copyTab(tab: FakeTab): FakeTab {
  return {
    ...tab,
    rows: tab.rows.map((row) => [...row]),
    formats: tab.formats.map((row) => [...row]),
    widths: new Map(tab.widths),
    developerMetadata: [...tab.developerMetadata],
  };
}

export interface Fault {
  readonly match: RegExp;
  readonly append?: boolean;
  readonly status?: number;
  readonly network?: boolean;
  /** Apply the change before failing, like an answer lost on the way back. */
  readonly applyFirst?: boolean;
}

export function resizeTab(tab: FakeTab, rowCount: number, columnCount: number): void {
  tab.rows.length = Math.min(tab.rows.length, rowCount);
  tab.formats.length = Math.min(tab.formats.length, rowCount);
  for (const row of tab.rows) row.length = Math.min(row.length, columnCount);
  for (const row of tab.formats) row.length = Math.min(row.length, columnCount);
  for (const column of [...tab.widths.keys()]) if (column >= columnCount) tab.widths.delete(column);
  tab.rowCount = rowCount;
  tab.columnCount = columnCount;
}

/** The first and last cell of a range such as 'Work'!B2:C4, counted from zero. A range without cells is the whole tab. */
export function cellsOf(range: string): {
  row: number;
  column: number;
  lastRow: number;
  lastColumn: number;
} {
  const match = /!\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+)?)?$/u.exec(range);
  if (match === null) return { row: 0, column: 0, lastRow: Infinity, lastColumn: Infinity };
  const columnOf = (letters: string): number =>
    Array.from(letters).reduce((sum, letter) => sum * 26 + (letter.codePointAt(0) ?? 64) - 64, 0) - 1;
  const [, first = "A", start = "1", last = first, end] = match;
  const row = Number(start) - 1;
  const lastRow = end !== undefined ? Number(end) - 1 : match[3] === undefined ? row : Infinity;
  return { row, column: columnOf(first), lastRow, lastColumn: columnOf(last) };
}

/** What a formula that asks the web for a table gives: its cells, or the error Google shows instead. */
export type FakeImport = readonly (readonly (string | number)[])[] | { readonly error: string };

/** A cell as Google describes it: what was entered, and what it shows. */
export function shownCell(entered: unknown, shown: unknown): Record<string, unknown> {
  const valueOf = (value: unknown): Record<string, unknown> | null =>
    typeof value === "number" ? { numberValue: value } : typeof value === "string" ? { stringValue: value } : null;
  const formula = typeof entered === "string" && entered.startsWith("=") ? { formulaValue: entered } : valueOf(entered);
  const error = (shown as { error?: string } | null)?.error;
  const effective = error === undefined ? valueOf(shown) : { errorValue: { type: "N_A", message: error } };
  return {
    ...(formula === null ? {} : { userEnteredValue: formula }),
    ...(effective === null ? {} : { effectiveValue: effective }),
  };
}

/** Writes cells into a row from a column on, and leaves the ones beside them. */
export function putCells(tab: FakeTab, row: number, column: number, values: readonly unknown[]): void {
  for (let index = tab.rows.length; index <= row; index++) tab.rows[index] = [];
  const cells = (tab.rows[row] ??= []);
  while (cells.length < column) cells.push("");
  cells.splice(column, values.length, ...values);
}
