import { EMPTY_PRICE_BOOK, type PriceBook, type PriceUse } from "../../../applications/prices/price-model";
import { canonicalJson } from "../../../core/integrity/canonical-json";
import { asRecord } from "../../../core/values/record";
import { type IsoDate, fromSpreadsheetSerial, toSpreadsheetSerial } from "../../../core/values/iso-date";
import { type RestClient, type RestFailure, type RestResult, callRest } from "../rest";
import type { FolderIdentity } from "../workbook/drive-folder";
import { SHEETS, fail, quotedRange } from "../workbook/sheets-api";
import { type TabInfo, listTabs } from "../workbook/tabs";
import { type FileTag, makeTaggedFile, taggedFiles } from "../workbook/tagged-files";
import { PRICE_HEAD, type PriceCell, bookOf, cellData, fundRows, priceRows } from "./price-tabs";

/** The tabs are known by these numbers, so a person can rename one. */
const TAB = { prices: 1, funds: 2, work: 3 } as const;
/** Where the key stands on the hidden tab. A formula names this cell, so the key itself is never read back. */
export const KEY_CELL = "$B$1";
/** Whether there is a key, then the day the requests were counted on, and their number. */
const STATE_CELLS = "B2:B5";

/** The prices file as last read. */
export interface PriceFile {
  readonly id: string;
  /** What the hidden tab is called now. */
  readonly work: string;
  readonly titles: { readonly prices: string; readonly funds: string };
  readonly hasKey: boolean;
  readonly use: PriceUse;
  readonly book: PriceBook;
}
export type PriceFileResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly failure: RestFailure | "changed" };

const priceTag = (identity: FolderIdentity): FileTag => ({
  key: identity.propertyKey,
  value: "prices-v1",
  mimeType: "application/vnd.google-apps.spreadsheet",
});

const batch = (
  rest: RestClient,
  token: string,
  id: string,
  requests: readonly unknown[],
): Promise<RestResult<unknown>> =>
  callRest(rest, token, {
    method: "POST",
    url: `${SHEETS}/${encodeURIComponent(id)}:batchUpdate`,
    body: { requests },
  });

function tabRequests(sheetId: number, rows: readonly (readonly PriceCell[])[], head: number): unknown[] {
  const columnCount = Math.max(1, ...rows.map((row) => row.length));
  return [
    {
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: {
            rowCount: rows.length + 1,
            columnCount,
            frozenRowCount: head,
          },
        },
        fields: "gridProperties(rowCount,columnCount,frozenRowCount)",
      },
    },
    {
      updateCells: {
        start: { sheetId, rowIndex: 0, columnIndex: 0 },
        rows: rows.map((row, index) => ({
          values: Array.from({ length: columnCount }, (_, column) => cellData(row[column] ?? "", index < head)),
        })),
        fields: "userEnteredValue,userEnteredFormat",
      },
    },
  ];
}

/** A column of a fund that is no longer held is folded out of sight. Its prices stay. */
const foldRequests = (book: PriceBook): unknown[] =>
  book.entries.map(({ held }, index) => ({
    updateDimensionProperties: {
      range: {
        sheetId: TAB.prices,
        dimension: "COLUMNS",
        startIndex: index + 1,
        endIndex: index + 2,
      },
      properties: { hiddenByUser: !held },
      fields: "hiddenByUser",
    },
  }));

const bookRequests = (book: PriceBook): unknown[] => [
  ...tabRequests(TAB.prices, priceRows(book), PRICE_HEAD),
  ...tabRequests(TAB.funds, fundRows(book), 1),
  ...foldRequests(book),
];

/** The hidden tab: the labels, and below them the place where one formula at a time stands for a moment. */
const workRequests = (use: PriceUse): unknown[] => [
  {
    updateCells: {
      start: { sheetId: TAB.work, rowIndex: 0, columnIndex: 0 },
      rows: ["Key", "Key added"].map((label) => ({
        values: [cellData(label, true)],
      })),
      fields: "userEnteredValue,userEnteredFormat",
    },
  },
  useRequest(use),
];

/** With their labels, because a file made before the hour was kept has none for it. */
const useRequest = ({ day, count, hour }: PriceUse): unknown => ({
  updateCells: {
    start: { sheetId: TAB.work, rowIndex: 2, columnIndex: 0 },
    rows: (
      [
        ["Requests counted on", { day }],
        ["Requests", count],
        ["Hour of the last request", hour ?? ""],
      ] as const
    ).map(([label, cell]) => ({ values: [cellData(label, true), cellData(cell, false)] })),
    fields: "userEnteredValue,userEnteredFormat",
  },
});

/** What a file made a moment ago needs. Its first tab, in the account's own language, goes. */
const setUp = (starter: readonly TabInfo[], use: PriceUse): unknown[] => [
  // The formulas and their answers are written the American way, and only this file may ask the web for prices.
  {
    updateSpreadsheetProperties: {
      properties: {
        locale: "en_US",
        importFunctionsExternalUrlAccessAllowed: true,
      },
      fields: "locale,importFunctionsExternalUrlAccessAllowed",
    },
  },
  ...[
    { sheetId: TAB.prices, title: "Prices" },
    { sheetId: TAB.funds, title: "Funds" },
    { sheetId: TAB.work, title: "Work", hidden: true },
  ].map((properties) => ({ addSheet: { properties } })),
  ...starter.map(({ id }) => ({ deleteSheet: { sheetId: id } })),
  ...bookRequests(EMPTY_PRICE_BOOK),
  ...workRequests(use),
];

/** The rows of a range in a batch read. Google leaves out empty rows and cells at the end. */
function rowsOf(value: unknown): unknown[][] {
  const rows = asRecord(value)?.["values"];
  return Array.isArray(rows) ? rows.map((row: unknown) => (Array.isArray(row) ? (row as unknown[]) : [])) : [];
}

async function readTabs(
  rest: RestClient,
  token: string,
  id: string,
  titles: {
    readonly prices: string;
    readonly funds: string;
    readonly work: string;
  },
  today: IsoDate,
): Promise<PriceFileResult<PriceFile>> {
  const ranges = [quotedRange(titles.prices), quotedRange(titles.funds), quotedRange(titles.work, STATE_CELLS)];
  const read = await callRest(rest, token, {
    method: "GET",
    url: `${SHEETS}/${encodeURIComponent(id)}/values:batchGet?${ranges.map((range) => `ranges=${encodeURIComponent(range)}`).join("&")}&valueRenderOption=UNFORMATTED_VALUE`,
  });
  if (!read.ok) return read;
  const found = asRecord(read.value)?.["valueRanges"];
  if (!Array.isArray(found) || found.length !== ranges.length) return { ok: false, failure: "unexpected" };
  const [prices, funds, state = []] = found.map(rowsOf);
  const book = bookOf(prices ?? [], funds ?? []);
  if (book === null) return { ok: false, failure: "changed" };
  const [hasKey, day, count, hour] = [0, 1, 2, 3].map((row) => state[row]?.[0]);
  const counted = typeof day === "number" ? fromSpreadsheetSerial(day, false) : null;
  return {
    ok: true,
    value: {
      id,
      work: titles.work,
      titles,
      hasKey: hasKey === "Yes",
      use: {
        day: counted ?? today,
        count: counted !== null && typeof count === "number" ? count : 0,
        hour: counted !== null && typeof hour === "number" ? hour : null,
      },
      book,
    },
  };
}

async function openFile(
  rest: RestClient,
  token: string,
  id: string,
  today: IsoDate,
): Promise<PriceFileResult<PriceFile>> {
  const seen = await listTabs(rest, token, id);
  if (!seen.ok) return seen;
  let tabs = seen.value;
  const [only, ...others] = tabs;
  if (only !== undefined && others.length === 0 && only.id !== TAB.prices) {
    // A file just made, or one whose making was cut short.
    const ready = await batch(rest, token, id, setUp([only], { day: today, count: 0, hour: null }));
    if (!ready.ok) return ready;
    const made = await listTabs(rest, token, id);
    if (!made.ok) return made;
    tabs = made.value;
  }
  const titleOf = (tab: number): string | undefined => tabs.find(({ id }) => id === tab)?.title;
  const [prices, funds, work] = [titleOf(TAB.prices), titleOf(TAB.funds), titleOf(TAB.work)];
  if (prices === undefined || funds === undefined || work === undefined) return { ok: false, failure: "changed" };
  return readTabs(rest, token, id, { prices, funds, work }, today);
}

/** The prices file, or null when there is none. With more than one, every device uses the oldest. */
export async function findPriceFile(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
  today: IsoDate,
): Promise<PriceFileResult<PriceFile | null>> {
  const files = await taggedFiles(rest, token, priceTag(identity));
  if (!files.ok) return files;
  const [oldest] = files.value;
  return oldest === undefined ? { ok: true, value: null } : openFile(rest, token, oldest.id, today);
}

/** The prices file, made when there is none, in the FolioDash folder where that is known. */
export async function ensurePriceFile(
  rest: RestClient,
  token: string,
  identity: FolderIdentity,
  folderId: string | undefined,
  today: IsoDate,
): Promise<PriceFileResult<PriceFile>> {
  const found = await findPriceFile(rest, token, identity, today);
  if (!found.ok) return found;
  if (found.value !== null) return { ok: true, value: found.value };
  const made = await makeTaggedFile(rest, token, priceTag(identity), `${identity.title} market prices`, folderId);
  return made.status === "failed" ? { ok: false, failure: made.failure } : openFile(rest, token, made.file.id, today);
}

/** Puts the key in its cell, as text. It is never read back: only the mark beside it is. */
export function writeKey(rest: RestClient, token: string, file: PriceFile, key: string): Promise<RestResult<unknown>> {
  return batch(rest, token, file.id, [
    {
      updateCells: {
        start: { sheetId: TAB.work, rowIndex: 0, columnIndex: 1 },
        rows: [key, "Yes"].map((text) => ({ values: [cellData(text, false)] })),
        fields: "userEnteredValue",
      },
    },
  ]);
}

/** Removes the key and its mark. The prices stay. */
export function removeKey(rest: RestClient, token: string, file: PriceFile): Promise<RestResult<unknown>> {
  return callRest(rest, token, {
    method: "POST",
    url: `${SHEETS}/${encodeURIComponent(file.id)}/values/${encodeURIComponent(quotedRange(file.work, "B1:B2"))}:clear`,
    body: {},
  });
}

/** Counts requests before they are made, so one that is cut short is counted too. */
export function writeUse(
  rest: RestClient,
  token: string,
  file: PriceFile,
  use: PriceUse,
): Promise<RestResult<unknown>> {
  return batch(rest, token, file.id, [useRequest(use)]);
}

const shownRows = (rows: readonly (readonly PriceCell[])[]): string =>
  canonicalJson(
    rows.map((row) => row.map((cell) => (typeof cell === "object" ? toSpreadsheetSerial(cell.day) : cell))),
  );

/** Writes the whole book in one step, then reads it back. It counts only when the file holds exactly that. */
export async function writeBook(
  rest: RestClient,
  token: string,
  file: PriceFile,
  book: PriceBook,
  today: IsoDate,
): Promise<PriceFileResult<PriceFile>> {
  const written = await batch(rest, token, file.id, bookRequests(book));
  if (!written.ok) return written;
  const read = await readTabs(rest, token, file.id, { ...file.titles, work: file.work }, today);
  if (!read.ok) return read;
  const same =
    shownRows(priceRows(read.value.book)) === shownRows(priceRows(book)) &&
    shownRows(fundRows(read.value.book)) === shownRows(fundRows(book));
  return same ? read : fail<PriceFile>("unexpected");
}
