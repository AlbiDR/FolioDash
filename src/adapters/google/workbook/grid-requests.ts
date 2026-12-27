import type { Grid, GridCell } from "../../../applications/ledger/sheet-grid";
import { EXPENSE_VIEW_TITLE, LEDGER_TAB, VIEW_TAB } from "../sheets-layout";
import type { TabInfo } from "./tabs";

const NAVY = { red: 0.12, green: 0.2, blue: 0.34 };
const BLUE = { red: 0.24, green: 0.46, blue: 0.72 };
const TEAL = { red: 0.12, green: 0.49, blue: 0.47 };
const SLATE = { red: 0.47, green: 0.52, blue: 0.6 };
const WHITE = { red: 1, green: 1, blue: 1 };
const PALE = { red: 0.95, green: 0.97, blue: 0.99 };
const FONT = "Arial";

/** The header band every FolioDash tab draws: bold white text on navy. */
const HEADER_FORMAT = {
  backgroundColor: NAVY,
  textFormat: { fontFamily: FONT, fontSize: 10, bold: true, foregroundColor: WHITE },
};

/** Where a managed view sorts and its tab colour: Holdings, then Expenses, then Bank tabs, then any other view. */
function viewStyle(role: string): { readonly order: string; readonly color: typeof NAVY } {
  if (role === VIEW_TAB) return { order: "0", color: NAVY };
  if (role === EXPENSE_VIEW_TITLE) return { order: "1", color: TEAL };
  return { order: `${role.startsWith("Bank ") ? "2" : "3"}${role}`, color: BLUE };
}

/** One change to a tab's properties; `fields` names exactly the properties sent. */
function sheetUpdate(properties: { readonly sheetId: number } & Record<string, unknown>, fields: string): unknown {
  return { updateSheetProperties: { properties, fields } };
}

/** The pixel size of a run of rows or columns. */
function sizeRequest(
  sheetId: number,
  dimension: "ROWS" | "COLUMNS",
  startIndex: number,
  endIndex: number,
  pixelSize: number,
): unknown {
  return {
    updateDimensionProperties: {
      range: { sheetId, dimension, startIndex, endIndex },
      properties: { pixelSize },
      fields: "pixelSize",
    },
  };
}

/** Rows across a readable report's columns, leaving out the one-cell margin on each side. */
function reportRows(
  sheetId: number,
  startRowIndex: number,
  endRowIndex: number,
  columns: number,
): Record<string, number> {
  return { sheetId, startRowIndex, endRowIndex, startColumnIndex: 1, endColumnIndex: columns - 1 };
}

/** The tabs that hold FolioDash's own records: kept hidden, formatted as data and placed after every readable tab. */
const isTechnicalTab = (tab: TabInfo): boolean =>
  tab.title === LEDGER_TAB || tab.expenseRecords || tab.checkpointRecords;

/** Move managed views to the front, preserving personal tabs' relative order. */
export function organizationRequests(tabs: readonly TabInfo[]): unknown[] {
  const views = tabs
    .filter((tab) => tab.viewRoles.length === 1 && !tab.financialRecords && tab.title !== LEDGER_TAB)
    .sort((a, b) => {
      const left = viewStyle(a.viewRoles[0] ?? "").order;
      const right = viewStyle(b.viewRoles[0] ?? "").order;
      return left.startsWith("2") && right.startsWith("2") ? right.localeCompare(left) : left.localeCompare(right);
    });
  const technical = tabs.filter((tab) => isTechnicalTab(tab));
  const managed = new Set([...views, ...technical].map((tab) => tab.id));
  const ordered = [...views, ...tabs.filter((tab) => !managed.has(tab.id)), ...technical];
  return [
    // Bringing each desired tab to index zero in reverse order avoids Google's
    // before-the-move index convention, including its no-op at current index + 1.
    ...ordered.toReversed().map((tab) => sheetUpdate({ sheetId: tab.id, index: 0 }, "index")),
    ...[...views, ...technical].map((tab) => {
      const hidden = isTechnicalTab(tab);
      const color = hidden ? SLATE : viewStyle(tab.viewRoles[0] ?? "").color;
      return sheetUpdate({ sheetId: tab.id, hidden, tabColorStyle: { rgbColor: color } }, "hidden,tabColorStyle");
    }),
  ];
}

export function technicalRequests(tabs: readonly TabInfo[]): unknown[] {
  // Google refuses to hide the last visible tab, and with it the whole batch.
  const mayHide = tabs.some((tab) => !isTechnicalTab(tab) && !tab.hidden);
  return tabs
    .filter((tab) => isTechnicalTab(tab))
    .flatMap((tab) => [
      ...(tab.hidden || !mayHide ? [] : [sheetUpdate({ sheetId: tab.id, hidden: true }, "hidden")]),
      sheetUpdate(
        { sheetId: tab.id, gridProperties: { frozenRowCount: 1, hideGridlines: true } },
        "gridProperties(frozenRowCount,hideGridlines)",
      ),
      {
        repeatCell: {
          range: { sheetId: tab.id },
          cell: {
            userEnteredFormat: {
              textFormat: { fontFamily: FONT, fontSize: 10 },
              verticalAlignment: "TOP",
              wrapStrategy: "CLIP",
              numberFormat: { type: "TEXT" },
            },
          },
          fields: "userEnteredFormat",
        },
      },
      {
        repeatCell: {
          range: { sheetId: tab.id, startRowIndex: 0, endRowIndex: 1 },
          cell: { userEnteredFormat: HEADER_FORMAT },
          fields: "userEnteredFormat",
        },
      },
      ...widthRequests(tab.id, tab.expenseRecords || tab.checkpointRecords ? [90, 600, 260] : [90, 120, 600, 260]),
    ]);
}

function numberFormatOf(pattern: string): { type: string; pattern: string } {
  if (pattern.includes("/")) return { type: "DATE", pattern };
  return { type: pattern.endsWith("%") ? "PERCENT" : "NUMBER", pattern };
}

function cellData(cell: GridCell, row: number): Record<string, unknown> {
  const header = cell.emphasis === "header";
  return {
    ...(cell.value === ""
      ? {}
      : {
          userEnteredValue: typeof cell.value === "number" ? { numberValue: cell.value } : { stringValue: cell.value },
        }),
    userEnteredFormat: {
      textFormat: header
        ? HEADER_FORMAT.textFormat
        : {
            fontFamily: FONT,
            fontSize: row === 1 && cell.emphasis === "strong" ? 18 : 10,
            foregroundColor: NAVY,
            bold: cell.emphasis !== null,
          },
      verticalAlignment: "MIDDLE",
      wrapStrategy: "WRAP",
      backgroundColor: header ? HEADER_FORMAT.backgroundColor : row % 2 === 0 ? PALE : WHITE,
      horizontalAlignment: cell.alignment ?? (typeof cell.value === "number" ? "RIGHT" : "LEFT"),
      ...(cell.format === null ? {} : { numberFormat: numberFormatOf(cell.format) }),
    },
  };
}

/** Equal neighbouring widths become one request. */
function widthRequests(sheetId: number, widths: readonly number[]): unknown[] {
  return widths.flatMap((width, column) => {
    if (column > 0 && widths[column - 1] === width) return [];
    let end = column + 1;
    while (widths[end] === width) end++;
    return [sizeRequest(sheetId, "COLUMNS", column, end, width)];
  });
}

/** The requests that fit and format one view tab once its sheet ID is known. */
export function viewRequests(
  tab: { readonly title: string; readonly grid: Grid },
  sheetId: number,
  knownId: number | undefined,
  rows: number,
  columns: number,
): unknown[] {
  const header = tab.grid.cells.findIndex((row) => row.filter((cell) => cell.emphasis === "header").length > 1);
  const requests: unknown[] = [{ clearBasicFilter: { sheetId } }, { unmergeCells: { range: { sheetId } } }];
  if (knownId !== undefined)
    requests.push(
      sheetUpdate(
        { sheetId, gridProperties: { rowCount: rows, columnCount: columns, frozenRowCount: 0, frozenColumnCount: 0 } },
        "gridProperties(rowCount,columnCount,frozenRowCount,frozenColumnCount)",
      ),
    );
  requests.push(
    sheetUpdate(
      {
        sheetId,
        gridProperties: {
          frozenRowCount: header < 0 ? 0 : header < 5 ? header + 1 : 2,
          frozenColumnCount: 0,
          hideGridlines: true,
        },
      },
      "gridProperties(frozenRowCount,frozenColumnCount,hideGridlines)",
    ),
    { repeatCell: { range: { sheetId }, cell: {}, fields: "userEnteredValue,userEnteredFormat" } },
    ...widthRequests(sheetId, tab.grid.widths),
    {
      updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        rows: tab.grid.cells.map((row, rowIndex) => ({ values: row.map((cell) => cellData(cell, rowIndex)) })),
        fields: "userEnteredValue,userEnteredFormat",
      },
    },
  );
  if (header >= 0)
    requests.push({
      repeatCell: {
        range: reportRows(sheetId, header, header + 1, columns),
        cell: { userEnteredFormat: HEADER_FORMAT },
        fields: "userEnteredFormat.backgroundColor,userEnteredFormat.textFormat",
      },
    });
  requests.push({
    autoResizeDimensions: { dimensions: { sheetId, dimension: "ROWS", startIndex: 0, endIndex: rows } },
  });
  // Holdings and daily expenses are readable reports. Bank tabs keep their source layout:
  // no filter over category subtotals and no merged notices, so the evidence keeps its positions.
  if (tab.title !== VIEW_TAB && tab.title !== EXPENSE_VIEW_TITLE) return requests;
  if (header >= 0) {
    const next = tab.grid.cells.findIndex(
      (row, index) =>
        index > header && (row.every((cell) => cell.value === "") || row.some((cell) => cell.emphasis === "header")),
    );
    const end = next < 0 ? rows - 1 : next;
    if (end > header + 1)
      requests.push({ setBasicFilter: { filter: { range: reportRows(sheetId, header, end, columns) } } });
  }
  // A long notice on its own row spans the report.
  tab.grid.cells.forEach((row, index) => {
    const filled = row.filter((cell) => cell.value !== "");
    const text = filled[0]?.value;
    if (filled.length === 1 && typeof text === "string" && text.length > 70 && columns > 3)
      requests.push(
        { mergeCells: { range: reportRows(sheetId, index, index + 1, columns), mergeType: "MERGE_ALL" } },
        sizeRequest(sheetId, "ROWS", index, index + 1, 64),
      );
  });
  return requests;
}
