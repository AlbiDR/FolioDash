import { priceVerdict, statedCurrency } from "../../core/prices/fund-prices";
import { type MarketPrices, euroPrices } from "../../core/prices/market-days";
import { type IsoDate, addDays, mondayOf } from "../../core/values/iso-date";
import {
  DOLLAR_RATE,
  type FundCoverage,
  type PriceBook,
  type PriceEntry,
  type PriceRefusal,
  type PriceUse,
} from "./price-model";
import type { PricedFund } from "./stated-prices";

/** What the free plan of the price service allows in a day. */
export const FREE_REQUESTS = 20;
/** Left alone every day, for a second device. */
const SPARED = 2;
/** How far back the free plan goes. */
const FREE_DAYS = 365;
/** A later request starts this long before the last saved price, to pick up prices that were corrected. */
const OVERLAP_DAYS = 14;
/** A statement can be valued with a price some days older than itself. */
const LEAD_DAYS = 7;
/**
 * A price that was not there yet is asked for again the same day: from this hour on, in universal time, because the
 * service brings the slowest prices in during the European morning, and never within this many hours of the last look.
 */
const AGAIN_FROM = 8;
const AGAIN_AFTER = 4;

export interface PriceRequest {
  readonly code: string;
  readonly name: string;
  readonly from: IsoDate;
  /** The last day that is wanted, for a fund that is no longer held. */
  readonly until: IsoDate | null;
}

const later = (one: IsoDate, other: IsoDate): IsoDate => (one > other ? one : other);
/** The years a statement can have are far from the edges of the calendar, so a date always comes back. */
const moved = (date: IsoDate, days: number): IsoDate => addDays(date, days) ?? date;

/** The last weekday before today: the newest day a price can be expected for. */
export function lastPriceDay(today: IsoDate): IsoDate {
  const yesterday = moved(today, -1);
  const friday = moved(mondayOf(yesterday) ?? yesterday, 4);
  return yesterday > friday ? friday : yesterday;
}

function requestFor(
  fund: PricedFund & { code: string },
  book: PriceBook,
  today: IsoDate,
  again = false,
): PriceRequest | null {
  const entry = book.entries.find(({ code }) => code === fund.code);
  const last = book.prices[fund.code]?.at(-1)?.date;
  const start = later(moved(fund.from, -LEAD_DAYS), moved(today, -FREE_DAYS));
  // A second time only for the newest price of a fund that is held and has prices.
  const asked = entry?.asked === today;
  if (asked !== again || (again && (last === undefined || fund.until !== null))) return null;
  if (fund.until !== null && fund.until < start) return null;
  const { code, name, until } = fund;
  // Never asked for, or an older statement was added since.
  if (last === undefined || entry?.since == null || start < entry.since) return { code, name, from: start, until };
  if (last >= (until ?? lastPriceDay(today))) return null;
  // The days after a closed fund's last price had their chance to arrive.
  if (until !== null && entry.asked !== null && entry.asked >= moved(until, OVERLAP_DAYS)) return null;
  return { code, name, from: later(start, moved(last, -OVERLAP_DAYS)), until };
}

/**
 * The requests to make now, within what is left of the day: what is missing, the fund that waited longest first. Only
 * what all the first requests leave over goes to funds whose newest price had not arrived earlier the same day.
 */
export function priceRequests(
  funds: readonly PricedFund[],
  book: PriceBook,
  use: PriceUse,
  today: IsoDate,
  hour: number,
  allowance = FREE_REQUESTS,
): {
  readonly requests: readonly PriceRequest[];
  readonly waiting: number;
  /** The allowance left something out. */
  readonly short: boolean;
} {
  const asked = (code: string): string => book.entries.find((entry) => entry.code === code)?.asked ?? "";
  const missing = (again: boolean): PriceRequest[] =>
    funds.flatMap((fund) =>
      fund.code === null ? [] : (requestFor({ ...fund, code: fund.code }, book, today, again) ?? []),
    );
  const wanted = missing(false).toSorted((one, other) =>
    asked(one.code) < asked(other.code) ? -1 : asked(one.code) > asked(other.code) ? 1 : 0,
  );
  const left = Math.max(0, allowance - SPARED - (use.day === today ? use.count : 0));
  const rested = use.day !== today || use.hour === null || hour - use.hour >= AGAIN_AFTER;
  const second = hour >= AGAIN_FROM && rested ? missing(true) : [];
  const all = [...wanted, ...second];
  return {
    requests: all.slice(0, left),
    waiting: Math.max(0, wanted.length - left),
    short: all.length > left,
  };
}

/** The dollar rate, asked for only when a statement prices a fund in dollars. It is not one of the counted requests. */
export function rateRequest(funds: readonly PricedFund[], book: PriceBook, today: IsoDate): PriceRequest | null {
  const [first, ...others] = funds.filter(({ stated }) => statedCurrency(stated) === "USD");
  if (first === undefined) return null;
  const from = others.reduce((earliest, fund) => (fund.from < earliest ? fund.from : earliest), first.from);
  return requestFor(
    {
      ...first,
      code: DOLLAR_RATE,
      name: "Dollars for one euro",
      from,
      until: null,
    },
    book,
    today,
  );
}

/** Why a fund's prices cannot be used, or null when they can, or when nobody can tell yet. */
export function refusalOf(fund: PricedFund, book: PriceBook): PriceRefusal | null {
  // Without an ISIN there is nothing to ask for.
  if (fund.code === null) return "missing";
  const currency = statedCurrency(fund.stated);
  if (currency !== null && currency !== "EUR" && currency !== "USD") return "currency";
  const series = book.prices[fund.code] ?? [];
  if (series.length === 0)
    return book.entries.some(({ code, asked }) => code === fund.code && asked !== null) ? "missing" : null;
  return priceVerdict(series, fund.stated) === "differs" ? "differs" : null;
}

/** The book with every fund's name, state and refusal as they are now. Funds that were never asked for are not in it. */
export function describedBook(book: PriceBook, funds: readonly PricedFund[]): PriceBook {
  const described = (entry: PriceEntry): PriceEntry => {
    const fund = funds.find(({ code }) => code === entry.code);
    if (fund === undefined) return entry;
    const currency = statedCurrency(fund.stated) ?? entry.currency;
    return {
      ...entry,
      name: fund.name,
      currency,
      held: fund.until === null,
      refusal: refusalOf(fund, book),
    };
  };
  return { ...book, entries: book.entries.map(described) };
}

/**
 * The prices the charts may draw, in euros: only those a statement confirms. A dollar price needs that day's rate, and a
 * fund whose statements name no currency was confirmed by its value in euros.
 */
export function confirmedPrices(funds: readonly PricedFund[], book: PriceBook): MarketPrices {
  return Object.fromEntries(
    funds.flatMap((fund) => {
      const series = fund.code === null ? [] : (book.prices[fund.code] ?? []);
      if (refusalOf(fund, book) !== null || priceVerdict(series, fund.stated) !== "matches") return [];
      const rates = statedCurrency(fund.stated) === "USD" ? (book.prices[DOLLAR_RATE] ?? []) : null;
      const prices = euroPrices(series, rates);
      return prices.length === 0 ? [] : [[fund.id, prices] as const];
    }),
  );
}

/** How far the prices of every fund held now reach, for Your data. */
export function fundCoverage(funds: readonly PricedFund[], book: PriceBook): readonly FundCoverage[] {
  return funds
    .filter(({ until }) => until === null)
    .map((fund) => {
      const series = fund.code === null ? [] : (book.prices[fund.code] ?? []);
      const confirmed = priceVerdict(series, fund.stated) === "matches";
      return {
        id: fund.id,
        name: fund.name,
        first: series[0]?.date ?? null,
        last: series.at(-1)?.date ?? null,
        state: refusalOf(fund, book) ?? (confirmed ? "used" : "waiting"),
      };
    });
}
