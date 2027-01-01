import { decimalToNumber, dividedBy, parseDecimal } from "../values/decimal";
import { type IsoDate, parseIsoDate, utcMidnight } from "../values/iso-date";
import type { EuroCents } from "../values/money";
import type { PriceSeries } from "./fund-prices";

/** What one share was worth in euros on each day with a published price, earliest first. */
export type EuroPrices = readonly (readonly [day: IsoDate, euros: number])[];

/** The published prices that agree with the bank statements, by the fund as the history knows it. */
export type MarketPrices = Readonly<Record<string, EuroPrices>>;

export const NO_MARKET_PRICES: MarketPrices = {};

/**
 * Published prices in euros. `rates` says how many dollars one euro bought each day, for a fund priced in dollars: a day
 * without a rate has no euro price.
 */
export function euroPrices(series: PriceSeries, rates: PriceSeries | null): EuroPrices {
  const rateOn = rates === null ? null : new Map(rates.map(({ date, price }) => [date, price]));
  return series.flatMap(({ date, price }) => {
    const own = parseDecimal(price);
    const rate = rateOn === null ? null : parseDecimal(rateOn.get(date) ?? "");
    if (own === null || (rateOn !== null && rate === null)) return [];
    return [[date, decimalToNumber(rate === null ? own : dividedBy(own, rate))] as const];
  });
}

/** Whether something read from the device has the MarketPrices shape: days in order, each with a price above zero. */
export function isMarketPrices(value: unknown): value is MarketPrices {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (days) =>
        Array.isArray(days) &&
        days.every((entry: unknown, index) => {
          if (!Array.isArray(entry) || entry.length !== 2) return false;
          const [day, euros] = entry as [unknown, unknown];
          const before = (days[index - 1] as readonly unknown[] | undefined)?.[0];
          return (
            typeof day === "string" &&
            parseIsoDate(day) === day &&
            (typeof before !== "string" || before < day) &&
            typeof euros === "number" &&
            Number.isFinite(euros) &&
            euros > 0
          );
        }),
    )
  );
}

/** A day with a published price: the value it gives, and how many of the funds held have one. The rest is estimated. */
export interface MarketDay {
  readonly time: number;
  readonly cents: number;
  readonly priced: number;
  readonly held: number;
}

/** The market days from one statement up to the next, or after the last one, where nothing recorded ends them. */
export interface MarketStretch {
  readonly start: number;
  readonly end: number | null;
  readonly days: readonly MarketDay[];
}

/** One fund at every statement date, with its published prices. */
export interface PricedHolding {
  readonly values: readonly (EuroCents | null)[];
  readonly netInvested: readonly (EuroCents | null)[];
  /** Its shares, as exact decimal text, where they are known. */
  readonly units: readonly (string | undefined)[];
  readonly prices: EuroPrices;
}

export interface MarketLine {
  readonly stretches: readonly MarketStretch[];
  /** At each statement, whether every fund has the same shares as at the one before it. */
  readonly sharesKept: readonly boolean[];
}

type Knot = readonly [time: number, cents: number];

const heldAt = (fund: PricedHolding, index: number): boolean => (fund.values[index] ?? 0) > 0;
const sharesAt = (fund: PricedHolding, index: number): number | null => {
  const read = parseDecimal(fund.units[index] ?? "");
  const shares = read === null ? 0 : decimalToNumber(read);
  return shares > 0 ? shares : null;
};

/** Where the days between two times start and end in a list of times in order. */
function daysBetweenTimes(days: readonly Knot[], from: number, to: number): readonly Knot[] {
  let low = 0;
  let high = days.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((days[middle]?.[0] ?? Infinity) <= from) low = middle + 1;
    else high = middle;
  }
  let end = low;
  while (end < days.length && (days[end]?.[0] ?? Infinity) < to) end++;
  return days.slice(low, end);
}

/** A fund's value on any day between two known ones: known on its own days, on the straight line between them elsewhere. */
function readerOf(known: readonly Knot[], first: Knot, last: Knot | null) {
  const knots = [first, ...known, ...(last === null ? [] : [last])];
  let at = 0;
  return (time: number): { readonly cents: number; readonly real: boolean } => {
    while (at + 1 < knots.length && (knots[at + 1]?.[0] ?? Infinity) <= time) at++;
    const [before, value] = knots[at] ?? first;
    const after = knots[at + 1];
    if (before === time) return { cents: value, real: true };
    // After the newest price the fund stands where it was.
    if (after === undefined) return { cents: value, real: false };
    return { cents: value + ((after[1] - value) * (time - before)) / (after[0] - before), real: false };
  };
}

/**
 * Reads each fund held from one statement up to the next; null for a fund not held. The shares are the ones of the
 * statement that opens the stretch: money counts at the statement that records it (FD-033).
 */
function stretchReaders(
  funds: readonly PricedHolding[],
  prices: readonly (readonly Knot[])[],
  times: readonly number[],
  index: number,
) {
  const start = times[index] ?? 0;
  const end = times[index + 1] ?? null;
  return funds.map((fund, at) => {
    if (!heldAt(fund, index)) return null;
    const shares = sharesAt(fund, index);
    const known = daysBetweenTimes(shares === null ? [] : (prices[at] ?? []), start, end ?? Infinity).map(
      ([time, euros]): Knot => [time, euros * 100 * (shares ?? 0)],
    );
    // Where the next statement would stand without the money it records.
    const moved = (fund.netInvested[index + 1] ?? 0) - (fund.netInvested[index] ?? 0);
    const last: Knot | null = end === null ? null : [end, (fund.values[index + 1] ?? 0) - moved];
    return { known, read: readerOf(known, [start, fund.values[index] ?? 0], last) };
  });
}

function stretchOf(
  funds: readonly PricedHolding[],
  prices: readonly (readonly Knot[])[],
  times: readonly number[],
  index: number,
): MarketStretch | null {
  const start = times[index];
  if (start === undefined) return null;
  const end = times[index + 1] ?? null;
  const held = stretchReaders(funds, prices, times, index).filter((fund) => fund !== null);
  const days = new Set(held.flatMap(({ known }) => known.map(([time]) => time)));
  if (days.size === 0) return null;
  return {
    start,
    end,
    days: [...days]
      .toSorted((one, other) => one - other)
      .map((time) => {
        const now = held.map(({ read }) => read(time));
        // Each fund in whole cents, so the funds on their own pages always add up to the portfolio.
        const total = now.reduce((sum, { cents }) => sum + Math.round(cents), 0);
        return {
          time,
          cents: total,
          priced: now.filter(({ real }) => real).length,
          held: now.length,
        };
      }),
  };
}

function sharesKept(funds: readonly PricedHolding[], count: number): readonly boolean[] {
  return Array.from({ length: count }, (_, index) =>
    funds.every(
      (fund) =>
        index > 0 &&
        heldAt(fund, index) === heldAt(fund, index - 1) &&
        (!heldAt(fund, index) ||
          (sharesAt(fund, index) !== null && sharesAt(fund, index) === sharesAt(fund, index - 1))),
    ),
  );
}

const knotsOf = (prices: EuroPrices): readonly Knot[] => prices.map(([day, euros]) => [utcMidnight(day), euros]);

/**
 * What the funds held were worth together on every day some fund has a published price: its shares at that price, in
 * euros. A fund without a price that day stands between its nearest known values, and the day says so in `priced`.
 * No statement reads it; the newest day also gives the figures that say "now" (`newestDay`). Null when no day has a price.
 */
export function marketValues(funds: readonly PricedHolding[], dates: readonly IsoDate[]): MarketLine | null {
  if (funds.every(({ prices }) => prices.length === 0)) return null;
  const times = dates.map(utcMidnight);
  const prices = funds.map((fund) => knotsOf(fund.prices));
  const stretches = times.flatMap((_, index) => stretchOf(funds, prices, times, index) ?? []);
  return stretches.length === 0 ? null : { stretches, sharesKept: sharesKept(funds, dates.length) };
}

/** What the funds were worth on a day that is no statement, and how many of those held have a price on it. */
export interface DayValues {
  /** In the order of the funds asked for; null for a fund not held. */
  readonly values: readonly (EuroCents | null)[];
  readonly priced: number;
  readonly held: number;
}

/**
 * What each fund was worth on days that are no statement: its published price of that day, or else an estimate on the
 * straight line between its known values around it, as the charts draw it. `days` are in order and after the first
 * statement.
 */
export function valuesOnDays(
  funds: readonly PricedHolding[],
  dates: readonly IsoDate[],
  days: readonly IsoDate[],
): readonly DayValues[] {
  const times = dates.map(utcMidnight);
  const prices = funds.map((fund) => knotsOf(fund.prices));
  let index = 0;
  let readers: ReturnType<typeof stretchReaders> | null = null;
  return days.map((day) => {
    const time = utcMidnight(day);
    while ((times[index + 1] ?? Infinity) <= time) {
      index++;
      readers = null;
    }
    readers ??= stretchReaders(funds, prices, times, index);
    const read = readers.map((fund) => fund?.read(time) ?? null);
    return {
      // Money paid in that was lost before the next statement would put the line below zero, where no value can be.
      values: read.map((fund) => (fund === null ? null : (Math.max(0, Math.round(fund.cents)) as EuroCents))),
      priced: read.filter((fund) => fund?.real === true).length,
      held: read.filter((fund) => fund !== null).length,
    };
  });
}

/** One fund's published price of one share, in hundredths of a euro, on the days it was held. Null when there is none. */
export function marketShares(fund: PricedHolding, dates: readonly IsoDate[]): MarketLine | null {
  const times = dates.map(utcMidnight);
  const prices = knotsOf(fund.prices);
  const stretches = times.flatMap((start, index): MarketStretch[] => {
    const end = times[index + 1] ?? null;
    if (!heldAt(fund, index) || sharesAt(fund, index) === null) return [];
    const days = daysBetweenTimes(prices, start, end ?? Infinity);
    return days.length === 0
      ? []
      : [
          {
            start,
            end,
            days: days.map(([time, euros]) => ({ time, cents: euros * 100, priced: 1, held: 1 })),
          },
        ];
  });
  return stretches.length === 0 ? null : { stretches, sharesKept: sharesKept([fund], dates.length) };
}
