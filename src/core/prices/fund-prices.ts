import {
  type Decimal,
  compareDecimals,
  decimalFromParts,
  decimalToString,
  decimalsEqual,
  parseDecimal,
  withoutExponent,
} from "../values/decimal";
import { type IsoDate, addDays, daysBetween } from "../values/iso-date";
import type { EuroCents } from "../values/money";

/** The price a fund published for one day, as exact decimal text in the fund's own currency. */
export interface PublishedPrice {
  readonly date: IsoDate;
  readonly price: string;
}
/** One price a day, earliest first. */
export type PriceSeries = readonly PublishedPrice[];

/** What one saved bank statement says of a fund's price. */
export interface StatedPrice {
  readonly date: IsoDate;
  readonly value: EuroCents;
  /** The shares it lists, as exact decimal text. */
  readonly units?: string;
  /** The price it lists, in `currency`. A statement typed by hand lists none. */
  readonly price?: string;
  readonly currency?: string;
}

/**
 * Whether published prices belong to the fund on the statements: `unconfirmed` when no statement can say yet, for example
 * because the prices do not reach its day.
 */
export type PriceVerdict = "matches" | "differs" | "unconfirmed";

const ZERO = BigInt(0);
const TWO = BigInt(2);
const TEN = BigInt(10);
/** A bank values a statement with the last price it has, which after a holiday is some days old. */
const PRICE_AGE_DAYS = 7;
/** No price is meant to be read with fewer decimals: a number cell shows 13.00 as 13. */
const LEAST_DECIMALS = 2;

/**
 * The days of an answer that hold a price above zero. Null when the answer cannot be trusted at all: a day that is not a
 * date, that comes twice or that is out of order.
 */
export function soundPrices(rows: readonly (readonly [IsoDate | null, number | null])[]): PriceSeries | null {
  const series: PublishedPrice[] = [];
  let before = "";
  for (const [date, price] of rows) {
    if (date === null || date <= before) return null;
    before = date;
    if (price !== null && Number.isFinite(price) && price > 0)
      series.push({ date, price: withoutExponent(String(price)) });
  }
  return series;
}

export interface MergedPrices {
  readonly series: PriceSeries;
  readonly added: number;
  /** Days whose saved price was replaced by another one. */
  readonly corrected: number;
}

/** Saved prices with an answer laid over them. A saved day is never dropped, and the same price again changes nothing. */
export function mergedPrices(saved: PriceSeries, fresh: PriceSeries): MergedPrices {
  const days = new Map(saved.map((entry) => [entry.date, entry.price]));
  let added = 0;
  let corrected = 0;
  for (const { date, price } of fresh) {
    const known = days.get(date);
    if (known === undefined) added++;
    else if (samePrice(known, price)) continue;
    else corrected++;
    days.set(date, price);
  }
  const series = [...days].map(([date, price]) => ({ date, price })).toSorted((a, b) => (a.date < b.date ? -1 : 1));
  return { series, added, corrected };
}

function samePrice(left: string, right: string): boolean {
  const [one, other] = [parseDecimal(left), parseDecimal(right)];
  return one !== null && other !== null && decimalsEqual(one, other);
}

/** Rounded half up to `scale` decimals. Prices are never below zero. */
function rounded(value: Decimal, scale: number): Decimal {
  if (value.scale <= scale) return value;
  const step = TEN ** BigInt(value.scale - scale);
  return decimalFromParts((value.units * TWO + step) / (step * TWO), scale);
}

/** The digits up to `scale` decimals, with the rest left off. */
function cut(value: Decimal, scale: number): Decimal {
  return value.scale <= scale ? value : decimalFromParts(value.units / TEN ** BigInt(value.scale - scale), scale);
}

/** Whether two prices are one price at `scale` decimals. Some banks round the longer one, others leave its last digits off. */
const samePriceAt = (one: Decimal, other: Decimal, scale: number): boolean =>
  [rounded, cut].some((shortened) => decimalsEqual(shortened(one, scale), shortened(other, scale)));

const scaleOf = (prices: readonly (string | undefined)[]): number =>
  Math.max(0, ...prices.map((price) => (price === undefined ? 0 : (parseDecimal(price)?.scale ?? 0))));

/** Whether the shares at this euro price are worth what the statement says, to the cent a rounding can move. */
function worth(units: Decimal, price: Decimal, value: EuroCents): boolean {
  const exact = decimalFromParts(units.units * price.units * TEN * TEN, units.scale + price.scale);
  const off = exact.units - BigInt(value) * TEN ** BigInt(exact.scale);
  return compareDecimals(decimalFromParts(off < ZERO ? -off : off, exact.scale), decimalFromParts(BigInt(1), 0)) <= 0;
}

/**
 * Compares published prices with every statement that names one, digit by digit and with no margin to guess: both are
 * shortened to the decimals the shorter of the two is written with, never fewer than two, by rounding or by leaving digits
 * off. One statement can miss, because the bank may have used
 * a price that was corrected later, so the fund matches when at least as many statements agree as do not.
 */
export function priceVerdict(series: PriceSeries, stated: readonly StatedPrice[]): PriceVerdict {
  const known = verdicts.get(series) ?? new WeakMap<readonly StatedPrice[], PriceVerdict>();
  verdicts.set(series, known);
  const verdict = known.get(stated) ?? verdictOf(series, stated);
  known.set(stated, verdict);
  return verdict;
}

/** The verdicts already given. Neither list ever changes, so the same two have the same verdict. */
const verdicts = new WeakMap<PriceSeries, WeakMap<readonly StatedPrice[], PriceVerdict>>();

/** Where the first price from a day on stands in the series, which is in the order of its days. */
function indexFrom(series: PriceSeries, day: IsoDate): number {
  let [low, high] = [0, series.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((series[middle] as PublishedPrice).date < day) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The prices published from one day to another, both included. */
function pricesWithin(series: PriceSeries, first: IsoDate, last: IsoDate): readonly Decimal[] {
  const found: Decimal[] = [];
  for (let index = indexFrom(series, first); index < series.length; index++) {
    const { date, price } = series[index] as PublishedPrice;
    if (date > last) break;
    const read = parseDecimal(price);
    if (read !== null) found.push(read);
  }
  return found;
}

function verdictOf(series: PriceSeries, stated: readonly StatedPrice[]): PriceVerdict {
  const scale = Math.max(
    LEAST_DECIMALS,
    Math.min(scaleOf(series.map(({ price }) => price)), scaleOf(stated.map(({ price }) => price))),
  );
  const begin = series[0]?.date;
  const last = series.at(-1)?.date;
  const reaches = (first: IsoDate, day: IsoDate): boolean =>
    begin !== undefined && last !== undefined && begin <= first && last >= day;
  let same = 0;
  let different = 0;
  for (const statement of stated) {
    const first = addDays(statement.date, -PRICE_AGE_DAYS);
    const near = first === null ? [] : pricesWithin(series, first, statement.date);
    const price = parseDecimal(statement.price ?? "");
    const units = parseDecimal(statement.units ?? "");
    const agrees =
      price !== null
        ? near.some((published) => samePriceAt(published, price, scale))
        : units !== null && near.some((published) => worth(units, published, statement.value));
    if (agrees) same++;
    // Without a listed price a difference may only mean another currency. And the price the bank used must be one that
    // could be here: not one from before the first day known, nor one still to come.
    else if (price !== null && first !== null && reaches(first, statement.date)) different++;
  }
  if (same > 0 && same >= different) return "matches";
  return different > 0 ? "differs" : "unconfirmed";
}

/** The currency the statements give a fund's price in: the latest one that says so. */
export function statedCurrency(stated: readonly StatedPrice[]): string | null {
  return (
    stated.toSorted((a, b) => (a.date < b.date ? 1 : -1)).find(({ currency }) => currency !== undefined)?.currency ??
    null
  );
}

/**
 * How many days after its own day the newest price was first seen. Known only when the fund was also asked for the day
 * before or earlier the same day, because otherwise it may have been there for longer.
 */
export function daysToArrive(
  saved: PriceSeries,
  fresh: PriceSeries,
  asked: IsoDate | null,
  today: IsoDate,
): number | null {
  const newest = fresh.at(-1)?.date;
  if (newest === undefined || asked === null || daysBetween(asked, today) > 1) return null;
  const before = saved.at(-1)?.date;
  return before !== undefined && newest > before ? daysBetween(newest, today) : null;
}

/** Exact text of a rate or price as a spreadsheet number gives it back. */
export function priceText(value: number): string | null {
  const parsed = parseDecimal(withoutExponent(String(value)));
  return parsed === null || parsed.units <= ZERO ? null : decimalToString(parsed);
}
