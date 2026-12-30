import type { PriceSeries } from "../../core/prices/fund-prices";
import type { IsoDate } from "../../core/values/iso-date";

/** The code of the column that holds how many dollars one euro buys. No fund can have it: an ISIN has twelve signs. */
export const DOLLAR_RATE = "USD";

/** Why a fund's published prices are not used. */
export type PriceRefusal =
  /** They are not the prices on the bank statements. */
  | "differs"
  /** The price service has none for this fund. */
  | "missing"
  /** The statements give its price in a currency FolioDash cannot turn into euros. */
  | "currency";

/** A fund held now, and how far its published prices reach. */
export interface FundCoverage {
  /** The fund as the history knows it. */
  readonly id: string;
  readonly name: string;
  readonly first: IsoDate | null;
  readonly last: IsoDate | null;
  /** `used` once a statement confirms its prices, `waiting` until one can, or why it is left out. */
  readonly state: "used" | "waiting" | PriceRefusal;
}

/** What is kept of one fund beside its prices. */
export interface PriceEntry {
  /** Its ISIN, or `DOLLAR_RATE`. */
  readonly code: string;
  readonly name: string;
  readonly currency: string | null;
  readonly held: boolean;
  /** The first day that was ever asked for. */
  readonly since: IsoDate | null;
  /** The last day on which an answer about it came. */
  readonly asked: IsoDate | null;
  /** How many saved prices were replaced by a corrected one. */
  readonly corrected: number;
  /** How many days its latest prices took to arrive, newest last. */
  readonly arrivals: readonly number[];
  readonly refusal: PriceRefusal | null;
}

/** Everything the prices file holds, the key apart. */
export interface PriceBook {
  readonly entries: readonly PriceEntry[];
  readonly prices: Readonly<Record<string, PriceSeries>>;
}
export const EMPTY_PRICE_BOOK: PriceBook = { entries: [], prices: {} };

/** How much of a day's free requests is used. */
export interface PriceUse {
  readonly day: IsoDate;
  readonly count: number;
  /** The hour of that day, in universal time, at which prices were last asked for. Null when it is not known. */
  readonly hour: number | null;
}

/** Why no new prices came. */
export type PriceProblem =
  /** The price service gave nothing: the key may be wrong, or it may not be answering. Google does not say which. */
  | "silent"
  /** Today's free requests are used up and something is still missing. */
  | "limit"
  /** Google could not be reached, or refused. */
  | "unreachable"
  /** The prices file holds something FolioDash did not write, so nothing in it was changed. */
  | "changed";

export type PricePlace =
  /** There is no key. `kept` says that prices saved earlier are still there. */
  | { readonly status: "off"; readonly kept: boolean }
  | {
      readonly status: "on";
      readonly funds: readonly FundCoverage[];
      readonly problem?: PriceProblem;
      /** While the first prices of a fund are being collected: how many funds of this run are done. */
      readonly filling?: { readonly done: number; readonly total: number };
    };

/** A key is one unbroken run of letters, digits, dots and dashes. Anything else was pasted by mistake. */
export function looksLikeKey(text: string): boolean {
  return /^[\w.-]{8,}$/u.test(text);
}
