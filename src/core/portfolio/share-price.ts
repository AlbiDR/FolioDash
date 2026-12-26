import type { EuroCents } from "../values/money";
import { type IsoDate, parseIsoDate } from "../values/iso-date";
import { parseDecimal } from "../values/decimal";

/**
 * The units of each fund that one saved bank statement lists (FD-034), by ISIN, as exact decimal text such as
 * `123.456`. Units are read from the statement, never stored in the ledger and never estimated.
 */
export interface StatementUnits {
  readonly date: IsoDate;
  readonly units: Readonly<Record<string, string>>;
  /** What one unit cost on average, by ISIN, for the funds whose cost the statement gives in euros. */
  readonly costs?: Readonly<Record<string, string>>;
}

/** Price per share is kept to this many decimal places of a euro, well past what any statement prints. */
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

/**
 * One fund's price per share at each date: the price on a date whose saved statement lists the fund's units, and
 * null everywhere else (no saved statement, a hand-entered statement, or no value). Never interpolated.
 */
export function sharePrices(
  dates: readonly IsoDate[],
  values: readonly (EuroCents | null)[],
  isin: string,
  statements: readonly StatementUnits[],
): (number | null)[] {
  const byDate = new Map(statements.map((statement) => [statement.date, statement.units[isin]]));
  return dates.map((date, index) => {
    const value = values[index];
    return value === null || value === undefined ? null : sharePrice(value, byDate.get(date));
  });
}

/** Whether a value read from storage or the device has the StatementUnits shape: an ISO date and decimal texts. */
export function isStatementUnits(value: unknown): value is StatementUnits {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const { date, units, costs } = value as Record<string, unknown>;
  return (
    typeof date === "string" &&
    parseIsoDate(date) === date &&
    isDecimalTexts(units) &&
    (costs === undefined || isDecimalTexts(costs))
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
