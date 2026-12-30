import { type PriceSeries, soundPrices } from "../../../core/prices/fund-prices";
import { asRecord } from "../../../core/values/record";
import { type IsoDate, fromSpreadsheetSerial, parseIsoDate } from "../../../core/values/iso-date";
import { DOLLAR_RATE } from "../../../applications/prices/price-model";
import type { PriceRequest } from "../../../applications/prices/price-plan";
import { type RestClient, type RestFailure, callRest } from "../rest";
import { SHEETS, quotedRange } from "../workbook/sheets-api";
import { KEY_CELL, type PriceFile } from "./price-file";

export type PriceAnswer =
  | { readonly status: "prices"; readonly series: PriceSeries }
  /** Nothing that could be used: refused, unknown there, or no answer in time. Google does not say which. */
  | { readonly status: "silent" }
  | { readonly status: "failed"; readonly failure: RestFailure };

/** How to wait for an answer Google is fetching: before each look, `wait` is given that look's milliseconds. */
export interface AnswerPace {
  readonly delays: readonly number[];
  readonly wait: (milliseconds: number) => Promise<void>;
}
/** About half a minute in all. */
export const ANSWER_DELAYS: readonly number[] = [1500, ...Array.from({ length: 11 }, () => 3000)];
/** Where the formula stands. Its answer spreads down and to the right from there. */
const FORMULA_CELL = "A6";
const ANSWER_CELLS = "A6:Z1000";

/**
 * The one formula that asks for a fund's prices, or for the European Central Bank's dollar rate. The key is named by its
 * cell and never written into the formula.
 */
export function priceFormula({ code, from, until }: PriceRequest): string {
  if (code === DOLLAR_RATE)
    return `=IMPORTDATA("https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?startPeriod=${from}&format=csvdata&detail=dataonly", ",", "en_US")`;
  const to = until === null ? "" : `&to=${until}`;
  return `=IMPORTDATA("https://eodhd.com/api/eod/${code}.EUFUND?from=${from}${to}&fmt=csv&api_token="&${KEY_CELL}, ",", "en_US")`;
}

interface Seen {
  readonly formula: string | null;
  readonly error: string | null;
  readonly value: string | number | null;
}

function seenCell(cell: unknown): Seen {
  const entered = asRecord(asRecord(cell)?.["userEnteredValue"])?.["formulaValue"];
  const shown = asRecord(asRecord(cell)?.["effectiveValue"]);
  const error = asRecord(shown?.["errorValue"]);
  const value = shown?.["numberValue"] ?? shown?.["stringValue"];
  return {
    formula: typeof entered === "string" ? entered : null,
    error: error === null ? null : typeof error["message"] === "string" ? error["message"] : "",
    value: typeof value === "string" || typeof value === "number" ? value : null,
  };
}

function gridOf(answer: unknown): readonly (readonly Seen[])[] {
  const list = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : []);
  const [sheet] = list(asRecord(answer)?.["sheets"]);
  const [data] = list(asRecord(sheet)?.["data"]);
  return list(asRecord(data)?.["rowData"]).map((row) => list(asRecord(row)?.["values"]).map(seenCell));
}

/** The dated prices of an answer, or null when it is anything else. */
function seriesOf(grid: readonly (readonly Seen[])[], code: string): PriceSeries | null {
  const [head = [], ...rows] = grid;
  const at = (label: string): number => head.findIndex(({ value }) => value === label);
  const [date, price] = code === DOLLAR_RATE ? [at("TIME_PERIOD"), at("OBS_VALUE")] : [at("Date"), at("Close")];
  if (date < 0 || price < 0) return null;
  const dayOf = (value: Seen["value"] | undefined): IsoDate | null =>
    typeof value === "number" ? fromSpreadsheetSerial(value, false) : parseIsoDate(value ?? "");
  const filled = rows.filter((row) => (row[date]?.value ?? null) !== null);
  return soundPrices(
    filled.map((row) => {
      const value = row[price]?.value;
      return [dayOf(row[date]?.value), typeof value === "number" ? value : null] as const;
    }),
  );
}

/**
 * How many requests a day the key allows. The service gives it beside the account's name and address, so the formula
 * takes out the one number and nothing else ever stands in a cell. Asking for it is not one of the counted requests.
 */
export const ALLOWANCE_FORMULA = `=REGEXEXTRACT(TEXTJOIN(",", TRUE, IMPORTDATA("https://eodhd.com/api/user?fmt=json&api_token="&${KEY_CELL}, ",", "en_US")), "dailyRateLimit\\W+(\\d+)")`;

type Grid = readonly (readonly Seen[])[];
type Fetched =
  | { readonly status: "seen"; readonly grid: Grid }
  | { readonly status: "silent" }
  | { readonly status: "failed"; readonly failure: RestFailure };

/** The prices of one fund, or the dollar rate. */
export async function askForPrices(
  rest: RestClient,
  token: string,
  file: PriceFile,
  request: PriceRequest,
  pace: AnswerPace,
): Promise<PriceAnswer> {
  const fetched = await letGoogleFetch(rest, token, file, priceFormula(request), pace);
  if (fetched.status !== "seen") return fetched;
  const series = seriesOf(fetched.grid, request.code);
  return series === null ? { status: "silent" } : { status: "prices", series };
}

/** The key's requests a day, or null when that could not be learned. */
export async function askForAllowance(
  rest: RestClient,
  token: string,
  file: PriceFile,
  pace: AnswerPace,
): Promise<number | null> {
  const fetched = await letGoogleFetch(rest, token, file, ALLOWANCE_FORMULA, pace);
  const allowance = fetched.status === "seen" ? Number(fetched.grid[0]?.[0]?.value ?? 0) : 0;
  return Number.isInteger(allowance) && allowance > 0 ? allowance : null;
}

/**
 * Has Google fetch one answer: the formula is written on the hidden tab, read once it has its answer, and always removed,
 * so Google cannot repeat the request later. It works while the file is closed.
 */
async function letGoogleFetch(
  rest: RestClient,
  token: string,
  file: PriceFile,
  formula: string,
  pace: AnswerPace,
): Promise<Fetched> {
  const values = `${SHEETS}/${encodeURIComponent(file.id)}/values/`;
  const cell = encodeURIComponent(quotedRange(file.work, FORMULA_CELL));
  const written = await callRest(rest, token, {
    method: "PUT",
    url: `${values}${cell}?valueInputOption=USER_ENTERED`,
    body: { values: [[formula]] },
  });
  let answer: Fetched = written.ok ? { status: "silent" } : { status: "failed", failure: written.failure };
  for (const delay of written.ok ? pace.delays : []) {
    await pace.wait(delay);
    const read = await callRest(rest, token, {
      method: "GET",
      url: `${SHEETS}/${encodeURIComponent(file.id)}?ranges=${encodeURIComponent(quotedRange(file.work, ANSWER_CELLS))}&fields=${encodeURIComponent("sheets(data(rowData(values(userEnteredValue,effectiveValue))))")}`,
    });
    if (!read.ok) {
      answer = { status: "failed", failure: read.failure };
      break;
    }
    const grid = gridOf(read.value);
    const first = grid[0]?.[0];
    // Another device may have put its own question there: its answer belongs to another fund.
    if (first !== undefined && first.formula !== formula) break;
    if (first === undefined || (first.value === null && (first.error === null || /loading/iu.test(first.error))))
      continue;
    answer = { status: "seen", grid };
    break;
  }
  const cleared = await callRest(rest, token, {
    method: "POST",
    url: `${values}${cell}:clear`,
    body: {},
  });
  return cleared.ok || answer.status === "failed" ? answer : { status: "failed", failure: cleared.failure };
}
