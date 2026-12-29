import {
  DOLLAR_RATE,
  type PriceBook,
  type PriceEntry,
  type PriceRefusal,
} from "../../../applications/prices/price-model";
import { type PublishedPrice, priceText } from "../../../core/prices/fund-prices";
import { parseIsin } from "../../../core/values/isin";
import { type IsoDate, fromSpreadsheetSerial, toSpreadsheetSerial } from "../../../core/values/iso-date";

/** A cell as it is written: a word, a number, a day or nothing. */
export type PriceCell = string | number | { readonly day: IsoDate };
type Rows = readonly (readonly unknown[])[];

const REFUSALS: Readonly<Record<PriceRefusal, string>> = {
  differs: "Not the prices on the statements",
  missing: "No published prices",
  currency: "Not in euros or dollars",
};
export const FUND_COLUMNS = [
  "Fund",
  "Code",
  "Currency",
  "State",
  "First price",
  "Latest price",
  "Days saved",
  "Asked from",
  "Last asked",
  "Corrected prices",
  "Days a price took to arrive",
  "Left out because",
] as const;
/** The rows above the first day: the names, then the codes the columns are known by. */
export const PRICE_HEAD = 2;

const day = (date: IsoDate | null | undefined): PriceCell => (date == null ? "" : { day: date });

/** The Prices tab: a row for each day and a column for each fund. */
export function priceRows(book: PriceBook): PriceCell[][] {
  const columns = book.entries.map(
    ({ code }) => new Map((book.prices[code] ?? []).map((entry) => [entry.date, Number(entry.price)])),
  );
  const days = [...new Set(columns.flatMap((prices) => [...prices.keys()]))].toSorted((a, b) => (a < b ? -1 : 1));
  return [
    ["Day", ...book.entries.map(({ name }) => name)],
    ["Code", ...book.entries.map(({ code }) => code)],
    ...days.map((date) => [{ day: date }, ...columns.map((prices) => prices.get(date) ?? "")]),
  ];
}

/** The Funds tab: a row for each fund, in the order of the columns. */
export function fundRows(book: PriceBook): PriceCell[][] {
  return [
    [...FUND_COLUMNS],
    ...book.entries.map((entry): PriceCell[] => {
      const series = book.prices[entry.code] ?? [];
      return [
        entry.name,
        entry.code,
        entry.currency ?? "",
        entry.code === DOLLAR_RATE ? "" : entry.held ? "Held" : "Closed",
        day(series[0]?.date),
        day(series.at(-1)?.date),
        series.length,
        day(entry.since),
        day(entry.asked),
        entry.corrected,
        entry.arrivals.join(", "),
        entry.refusal === null ? "" : REFUSALS[entry.refusal],
      ];
    }),
  ];
}

const blank = (value: unknown): boolean => value === undefined || value === null || value === "";
const wordOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "");
const dayOf = (value: unknown): IsoDate | null =>
  typeof value === "number" ? fromSpreadsheetSerial(value, false) : null;
const countOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : null;

function entryOf(row: readonly unknown[]): PriceEntry | null {
  const code = wordOf(row[1]);
  const state = wordOf(row[3]);
  const corrected = countOf(row[9]);
  const words = wordOf(row[10]);
  const arrivals = words === "" ? [] : words.split(",").map(Number);
  const reason = wordOf(row[11]);
  const refusal = (Object.keys(REFUSALS) as PriceRefusal[]).find((key) => REFUSALS[key] === reason) ?? null;
  const [since, asked] = [dayOf(row[7]), dayOf(row[8])];
  const sound =
    (code === DOLLAR_RATE ? state === "" : parseIsin(code) === code && (state === "Held" || state === "Closed")) &&
    corrected !== null &&
    arrivals.every((days) => Number.isInteger(days)) &&
    (since !== null || blank(row[7])) &&
    (asked !== null || blank(row[8])) &&
    (refusal !== null || reason === "") &&
    row.slice(FUND_COLUMNS.length).every(blank);
  if (!sound) return null;
  const currency = wordOf(row[2]);
  return {
    code,
    name: wordOf(row[0]),
    currency: currency === "" ? null : currency,
    held: state !== "Closed",
    since,
    asked,
    corrected,
    arrivals,
    refusal,
  };
}

/**
 * What the two tabs hold, or null when they hold anything FolioDash would not have written there: a column without its
 * fund, a day that is no day or out of order, a word where a price belongs. Such a file is left exactly as it is.
 */
export function bookOf(prices: Rows, funds: Rows): PriceBook | null {
  const [head = [], ...rows] = funds;
  if (head.length !== FUND_COLUMNS.length || !FUND_COLUMNS.every((label, index) => head[index] === label)) return null;
  const entries = rows.map(entryOf);
  if (entries.some((entry) => entry === null)) return null;
  const known = entries as PriceEntry[];
  const codes = known.map(({ code }) => code);
  const [names = [], labels = [], ...days] = prices;
  if (new Set(codes).size !== codes.length || names[0] !== "Day" || labels[0] !== "Code") return null;
  if (labels.length !== codes.length + 1 || names.length > labels.length) return null;
  if (!codes.every((code, index) => labels[index + 1] === code)) return null;
  const series = codes.map((): PublishedPrice[] => []);
  let before = "";
  for (const row of days) {
    const date = dayOf(row[0]);
    if (date === null || date <= before || row.length > labels.length) return null;
    before = date;
    for (const [index, kept] of series.entries()) {
      const cell = row[index + 1];
      if (blank(cell)) continue;
      const price = typeof cell === "number" ? priceText(cell) : null;
      if (price === null) return null;
      kept.push({ date, price });
    }
  }
  return {
    entries: known,
    prices: Object.fromEntries(codes.map((code, index) => [code, series[index] ?? []])),
  };
}

/** A cell as the Sheets API writes it. */
export function cellData(cell: PriceCell, bold: boolean): Record<string, unknown> {
  const strong = bold ? { userEnteredFormat: { textFormat: { bold: true } } } : {};
  if (cell === "") return strong;
  if (typeof cell === "string") return { userEnteredValue: { stringValue: cell }, ...strong };
  if (typeof cell === "number") return { userEnteredValue: { numberValue: cell }, ...strong };
  return {
    userEnteredValue: { numberValue: toSpreadsheetSerial(cell.day) },
    userEnteredFormat: {
      numberFormat: { type: "DATE", pattern: "d mmm yyyy" },
    },
  };
}
