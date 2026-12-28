import { MINUS_SIGN } from "./signs";

declare const euroCentsBrand: unique symbol;

/** Euro money as a whole number of cents. Never a binary-float amount of euros. */
export type EuroCents = number & { readonly [euroCentsBrand]: true };

const MAX_CENTS = BigInt(Number.MAX_SAFE_INTEGER);
const ITALIAN_AMOUNT = /^([+\u2212-]?) ?(\d+|[1-9]\d{0,2}(?:(?:\.\d{3})+|(?: \d{3})+))(?:,(\d{1,2}))?$/u;
const US_AMOUNT = /^([+-]?) ?(\d+|[1-9]\d{0,2}(?:(?:,\d{3})+|(?: \d{3})+))(?:\.(\d{1,2}))?$/u;
const PLAIN_DECIMAL = /^([+-]?)(\d+)(?:\.(\d+))?$/u;

// Built with BigInt() calls rather than literals, so the constants are ordinary values.
const TWO = BigInt(2);
const HUNDRED = BigInt(100);
// Decimal text is scaled to 1e-12 euro, so one cent is 1e10 units.
const DECIMAL_DIGITS = 12;
const CENT_UNITS = BigInt(10) ** BigInt(10);
// Float noise from a double (for example 1234.560000000001) is far below 1e-6 euro.
const NOISE_LIMIT_UNITS = BigInt(10) ** BigInt(6);

function fromBigInt(value: bigint): EuroCents | null {
  if (value > MAX_CENTS || value < -MAX_CENTS) return null;
  return Number(value) as EuroCents;
}

/** Zero euros. */
export const ZERO_CENTS = 0 as EuroCents;

/** Accepts only safe whole numbers of cents. */
export function toEuroCents(value: number): EuroCents | null {
  if (!Number.isSafeInteger(value)) return null;
  return (value === 0 ? 0 : value) as EuroCents;
}

export function addCents(left: EuroCents, right: EuroCents): EuroCents | null {
  return toEuroCents(left + right);
}

export function subtractCents(left: EuroCents, right: EuroCents): EuroCents | null {
  return toEuroCents(left - right);
}

/**
 * A written figure without its euro sign and the space around it. A space inside it stays, as one ordinary space: it may
 * stand for thousands (`1 234`), but `100 50` is not 10.050 and must never be read so.
 */
export function bareFigure(text: string): string {
  const figure = text.replace(/\s+/gu, " ").trim();
  return figure.replace(/^([+\u2212-]?) ?€ ?/u, "$1").replace(/ ?€$/u, "");
}

/**
 * Parses an amount typed by a person in Italian notation: dot or space for thousands,
 * comma for at most two decimals, optional sign and euro sign. Ambiguous or
 * foreign forms such as `1.5`, `100 50` or `1,000.50` are rejected, not guessed. A minus may be typed as a hyphen or, as the
 * app shows it, as the minus sign.
 */
export function parseItalianAmount(text: string): EuroCents | null {
  const match = ITALIAN_AMOUNT.exec(bareFigure(text));
  if (!match) return null;
  const whole = (match[2] ?? "").replace(/[. ]/gu, "");
  const fraction = (match[3] ?? "").padEnd(2, "0");
  const cents = BigInt(whole) * HUNDRED + BigInt(fraction);
  return fromBigInt(match[1] === "-" || match[1] === MINUS_SIGN ? -cents : cents);
}

/**
 * Parses an amount in US notation (comma for thousands, dot for at most two
 * decimals). `0,500` is no thousands and is not read. Only used to recognise a re-saved bank file, never for typed input.
 */
export function parseUsAmount(text: string): EuroCents | null {
  const match = US_AMOUNT.exec(bareFigure(text));
  if (!match) return null;
  const whole = (match[2] ?? "").replace(/[, ]/gu, "");
  const fraction = (match[3] ?? "").padEnd(2, "0");
  const cents = BigInt(whole) * HUNDRED + BigInt(fraction);
  return fromBigInt(match[1] === "-" ? -cents : cents);
}

/**
 * Reads a plain decimal such as `1234.56` exactly, without binary floating
 * point, and returns whole cents. Float noise far below a cent is absorbed;
 * a value that genuinely needs more than two decimals, or uses an exponent, is
 * rejected.
 */
export function parseDecimalAsCents(text: string): EuroCents | null {
  const match = PLAIN_DECIMAL.exec(text.trim());
  if (!match) return null;
  const fraction = (match[3] ?? "").slice(0, DECIMAL_DIGITS).padEnd(DECIMAL_DIGITS, "0");
  const units = BigInt((match[2] ?? "") + fraction);
  const cents = (units + CENT_UNITS / TWO) / CENT_UNITS;
  const exact = cents * CENT_UNITS;
  const residual = units > exact ? units - exact : exact - units;
  if (residual > NOISE_LIMIT_UNITS) return null;
  return fromBigInt(match[1] === "-" ? -cents : cents);
}

/** Display form only, for example `12.345,67€`, with no space before the symbol. Never parse this string back to obtain a stored value. */
export function formatEuro(amount: EuroCents): string {
  const magnitude = BigInt(Math.abs(amount));
  const euros = (magnitude / HUNDRED).toString().replace(/\B(?=(\d{3})+(?!\d))/gu, ".");
  const cents = (magnitude % HUNDRED).toString().padStart(2, "0");
  return `${amount < 0 ? MINUS_SIGN : ""}${euros},${cents}€`;
}

/**
 * Display only: cents as a plain number of euros for chart geometry and axis
 * scales. Never store, add or compare money with the result; use cents.
 */
export function centsToEuros(cents: number): number;
export function centsToEuros(cents: number | null): number | null;
export function centsToEuros(cents: number | null): number | null {
  return cents === null ? null : cents / 100;
}

/** Display only, with an explicit sign for gains and losses, for example `+70,00€`. */
export function formatSignedEuro(amount: EuroCents): string {
  return amount > 0 ? `+${formatEuro(amount)}` : formatEuro(amount);
}
