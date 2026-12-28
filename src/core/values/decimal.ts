/** An exact decimal number: `units` scaled down by 10^`scale`. */
export interface Decimal {
  readonly units: bigint;
  readonly scale: number;
}

// Built with BigInt() rather than literals.
const ZERO = BigInt(0);
const TEN = BigInt(10);
const PLAIN_DECIMAL = /^([+-]?)(\d+)(?:\.(\d+))?$/u;

export function decimalFromParts(units: bigint, scale: number): Decimal {
  return { units, scale };
}

/** Reads `12`, `-0.5` or `123.456` exactly. No exponent, no separators. */
export function parseDecimal(text: string): Decimal | null {
  const match = PLAIN_DECIMAL.exec(text.trim());
  if (!match) return null;
  const fraction = match[3] ?? "";
  const units = BigInt((match[2] ?? "") + fraction);
  return { units: match[1] === "-" ? -units : units, scale: fraction.length };
}

/**
 * The text of a spreadsheet's number cell without an exponent: some programs write 12345678 as `1.2345678E7`. The digits
 * are moved and never rounded. Any other text comes back as it is, also an exponent far past any figure of a statement.
 */
export function withoutExponent(text: string): string {
  const match = /^([+-]?)(\d+)(?:\.(\d+))?[eE]([+-]?\d{1,2})$/u.exec(text.trim());
  if (match === null) return text;
  const [, sign = "", whole = "", fraction = "", exponent = "0"] = match;
  const scale = fraction.length - Number(exponent);
  const units = BigInt(whole + fraction) * (scale < 0 ? TEN ** BigInt(-scale) : BigInt(1));
  return decimalToString({ units: sign === "-" ? -units : units, scale: Math.max(scale, 0) });
}

// No count, price or rate of a statement is written with more decimals than this.
const STATED_DECIMALS = 6;
// What storing a number in binary adds to it, such as 100.45600000000002, is far smaller than this one part in 10^8.
const DUST_DECIMALS = 8;

/**
 * A number cell without the dust that storing it in binary leaves (`100.45600000000002` is `100.456`), so the same
 * count is the same count on every statement. A number that really has more decimals keeps every one.
 */
export function withoutDust(value: Decimal): Decimal {
  if (value.scale <= DUST_DECIMALS) return value;
  const step = TEN ** BigInt(value.scale - STATED_DECIMALS);
  const magnitude = value.units < ZERO ? -value.units : value.units;
  let units = (magnitude + step / BigInt(2)) / step;
  const apart = units * step - magnitude;
  if ((apart < ZERO ? -apart : apart) * TEN ** BigInt(DUST_DECIMALS) >= TEN ** BigInt(value.scale)) return value;
  let scale = STATED_DECIMALS;
  for (; scale > 0 && units % TEN === ZERO; scale -= 1) units /= TEN;
  return { units: value.units < ZERO ? -units : units, scale };
}

/** Exact canonical text, keeping every digit, for example `123.456`. */
export function decimalToString(value: Decimal): string {
  const negative = value.units < ZERO;
  const digits = (negative ? -value.units : value.units).toString().padStart(value.scale + 1, "0");
  const whole = digits.slice(0, digits.length - value.scale);
  const fraction = digits.slice(digits.length - value.scale);
  return `${negative ? "-" : ""}${whole}${value.scale > 0 ? `.${fraction}` : ""}`;
}

/** Value equality, so `1.50` equals `1.5`. */
export function decimalsEqual(left: Decimal, right: Decimal): boolean {
  const scale = Math.max(left.scale, right.scale);
  return left.units * TEN ** BigInt(scale - left.scale) === right.units * TEN ** BigInt(scale - right.scale);
}

/** Below zero when `left` is the smaller, above zero when it is the larger, 0 when both are the same amount. */
export function compareDecimals(left: Decimal, right: Decimal): number {
  const scale = Math.max(left.scale, right.scale);
  const apart = left.units * TEN ** BigInt(scale - left.scale) - right.units * TEN ** BigInt(scale - right.scale);
  return apart < ZERO ? -1 : apart > ZERO ? 1 : 0;
}

/** Approximate value, for plausibility checks only. Never store the result. */
export function decimalToNumber(value: Decimal): number {
  return Number(value.units) / 10 ** value.scale;
}

/** One positive number divided by another, rounded half up to `places` decimals. */
export function dividedBy(value: Decimal, divisor: Decimal, places = 6): Decimal {
  const top = value.units * TEN ** BigInt(divisor.scale + places);
  const bottom = divisor.units * TEN ** BigInt(value.scale);
  return { units: (top * BigInt(2) + bottom) / (bottom * BigInt(2)), scale: places };
}
