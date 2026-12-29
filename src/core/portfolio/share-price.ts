import type { EuroCents } from "../values/money";
import { parseFundId, parseIsin } from "../values/isin";
import { type IsoDate, parseIsoDate } from "../values/iso-date";
import { type Decimal, decimalToString, decimalsEqual, parseDecimal } from "../values/decimal";

/**
 * The units of each fund that one saved bank statement lists (FD-034), by ISIN, as exact decimal text such as
 * `123.456`. Units are read from the statement, never stored in the ledger and never estimated.
 */
export interface StatementUnits {
  readonly date: IsoDate;
  readonly units: Readonly<Record<string, string>>;
  /** What one unit cost on average, by ISIN, for the funds whose cost the statement gives in euros. */
  readonly costs?: Readonly<Record<string, string>>;
  /** Funds the history knows by name, by the ISIN this statement lists them under (FD-039). */
  readonly listed?: Readonly<Record<string, string>>;
}

/** Every fund known by its name that some statement lists under an ISIN, by that ISIN. The latest statement decides. */
export function listedFunds(statements: readonly StatementUnits[]): Readonly<Record<string, string>> {
  return Object.assign(
    {},
    ...statements
      .toSorted((one, other) => one.date.localeCompare(other.date))
      .map((statement) => statement.listed ?? {}),
  ) as Record<string, string>;
}

/** Value per share is kept to this many decimal places of a euro, well past what any statement prints. */
const PRICE_DECIMALS = 6;
const HUNDRED = BigInt(100);
const TEN = BigInt(10);
const ZERO = BigInt(0);
const TWO = BigInt(2);

/**
 * One share's euro price: the statement's euro value divided by its units, rounded half away from zero to
 * PRICE_DECIMALS. A fund priced in dollars is already in euros, because its value is. Null without a positive number
 * of units, so a missing, closed or unreadable position leaves a gap rather than a made-up price.
 */
export function sharePrice(value: EuroCents, units: string | undefined): number | null {
  const parsed = units === undefined ? null : parseDecimal(units);
  if (parsed === null || parsed.units <= ZERO || value <= 0) return null;
  // value / 100 / (units / 10^scale), scaled up by 10^PRICE_DECIMALS and kept whole until the last step.
  const numerator = BigInt(value) * TEN ** BigInt(parsed.scale + PRICE_DECIMALS);
  const denominator = parsed.units * HUNDRED;
  const whole = (numerator * TWO + denominator) / (denominator * TWO);
  return Number(whole) / 10 ** PRICE_DECIMALS;
}

/** At each date, the last count listed on or before it in reading order, kept only while `joined` links date to date. */
function carriedCounts(
  listed: readonly (string | undefined)[],
  joined: (index: number) => boolean,
): (Decimal | null)[] {
  let count: Decimal | null = null;
  return listed.map((text, index) => {
    if (!joined(index)) count = null;
    if (text !== undefined) {
      const read = parseDecimal(text);
      count = read !== null && read.units > ZERO ? read : null;
    }
    return count;
  });
}

/**
 * One fund's units at each date (FD-034): what the statement lists, or, where it lists none, the count of the nearest
 * statement that does, earlier or later, as long as the fund was held and no money moved in or out of it all the way
 * between them. The shares are then the same ones, so the count is known and not estimated. A purchase, a sale, an
 * unconfirmed cash figure or a date without a value ends the stretch, and two sides that disagree leave a gap.
 * `cashUnmoved` says, for each date, that nothing moved since the date before it.
 */
export function knownUnits(
  listed: readonly (string | undefined)[],
  values: readonly (EuroCents | null)[],
  cashUnmoved: readonly boolean[],
): (string | undefined)[] {
  /** Whether the same shares were held at this date and at the one before it. */
  const joined = (index: number): boolean =>
    (values[index - 1] ?? 0) > 0 && (values[index] ?? 0) > 0 && cashUnmoved[index] === true;
  const size = listed.length;
  const earlier = carriedCounts(listed, joined);
  const later = carriedCounts(listed.toReversed(), (index) => joined(size - index)).toReversed();
  return listed.map((text, index) => {
    if (text !== undefined) return text;
    const before = earlier[index] ?? null;
    const after = later[index] ?? null;
    if (before !== null && after !== null && !decimalsEqual(before, after)) return undefined;
    const count = before ?? after;
    return count === null ? undefined : decimalToString(count);
  });
}

/** `knownUnits` for one fund of the saved statements. */
export function unitsOnDates(
  dates: readonly IsoDate[],
  values: readonly (EuroCents | null)[],
  isin: string,
  statements: readonly StatementUnits[],
  cashUnmoved: readonly boolean[] = [],
): (string | undefined)[] {
  const byDate = new Map(statements.map((statement) => [statement.date, statement.units[isin]]));
  return knownUnits(
    dates.map((date) => byDate.get(date)),
    values,
    cashUnmoved,
  );
}

/**
 * One fund's value per share at each date: the price wherever its units are known (`knownUnits`), and null everywhere
 * else. The price itself is never interpolated.
 */
export function sharePrices(
  dates: readonly IsoDate[],
  values: readonly (EuroCents | null)[],
  isin: string,
  statements: readonly StatementUnits[],
  cashUnmoved: readonly boolean[] = [],
): (number | null)[] {
  const units = unitsOnDates(dates, values, isin, statements, cashUnmoved);
  return dates.map((_, index) => {
    const value = values[index];
    return value === null || value === undefined ? null : sharePrice(value, units[index]);
  });
}

/** What a changed count did to the price line: `from` shares became `to`, with no money between them. */
export interface CountChange {
  readonly from: string;
  readonly to: string;
}

/**
 * At each date, the change of the share count since the last date it was known, where no money moved all the way between
 * them: a split, a payout taken as shares, or a count typed wrong. The prices on both sides are then of different shares,
 * so they may not be joined. Null everywhere else, also where money explains the change.
 */
export function unpaidCountChanges(
  dates: readonly IsoDate[],
  values: readonly (EuroCents | null)[],
  isin: string,
  statements: readonly StatementUnits[],
  cashUnmoved: readonly boolean[],
): (CountChange | null)[] {
  const byDate = new Map(statements.map((statement) => [statement.date, statement.units[isin]]));
  let last: Decimal | null = null;
  return dates.map((date, index) => {
    if (!((values[index] ?? 0) > 0) || cashUnmoved[index] !== true) last = null;
    const text = byDate.get(date);
    const read = text === undefined ? null : parseDecimal(text);
    if (read === null || read.units <= ZERO) return null;
    const before = last;
    last = read;
    return before === null || decimalsEqual(before, read)
      ? null
      : { from: decimalToString(before), to: decimalToString(read) };
  });
}

/** Whether a value read from storage or the device has the StatementUnits shape: an ISO date and decimal texts. */
export function isStatementUnits(value: unknown): value is StatementUnits {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const { date, units, costs, listed } = value as Record<string, unknown>;
  return (
    typeof date === "string" &&
    parseIsoDate(date) === date &&
    isDecimalTexts(units) &&
    (costs === undefined || isDecimalTexts(costs)) &&
    (listed === undefined || isListed(listed))
  );
}

function isListed(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([isin, known]) => parseIsin(isin) === isin && typeof known === "string" && parseFundId(known) === known,
    )
  );
}

function isDecimalTexts(value: unknown): boolean {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    Object.values(value).every((text) => typeof text === "string" && /^\d+(?:\.\d+)?$/u.test(text))
  );
}
