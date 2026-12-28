import { type EuroCents, bareFigure, formatEuro } from "../../../../core/values/money";

const ITALIAN_DECIMAL = /^([1-9]\d{0,2}(?:(?:\.\d{3})+|(?: \d{3})+)|\d+)(?:,(\d{1,6}))?$/u;

/** Italian notation (`1.234,5678`) as plain decimal text (`1234.5678`), or null when it is not a number above zero.
 * `0.500` is null too: no thousands start with a zero, so its point can only be meant as a comma, and 500 would be wrong. */
export function plainDecimal(typed: string | undefined): string | null {
  const match = ITALIAN_DECIMAL.exec(bareFigure(typed ?? ""));
  if (match === null) return null;
  const whole = (match[1] ?? "").replace(/[. ]/gu, "").replace(/^0+(?=\d)/u, "");
  const text = match[2] === undefined ? whole : `${whole}.${match[2]}`;
  return /[1-9]/u.test(text) ? text : null;
}

/** An optional figure is fine when empty or readable; it is wrong only when something unreadable was typed. */
export function isUnreadableFigure(typed: string | undefined): boolean {
  return (typed ?? "").trim() !== "" && plainDecimal(typed) === null;
}

/** What is wrong with a figure `isUnreadableFigure` refuses, in words that say what to type instead. */
export function figureProblem(typed: string, example: string, what: "a number" | "an amount"): string {
  const figure = bareFigure(typed);
  if (/^[\d ]+(?:\.\d{3})*,\d{7,}$/u.test(figure)) return `Use up to six decimals, for example ${example}.`;
  if (/\d/u.test(figure) && figure.includes(".")) return `Use a comma for decimals, for example ${example}.`;
  return `Enter ${what} above zero, for example ${example}.`;
}

/**
 * Plain decimal text (`1234.50`) in Italian notation (`1.234,5`), with no more decimals than it needs, or `least`: a share
 * count, or what one share costs.
 *
 * @catalogue Amounts and privacy
 * @instead `toLocaleString` or a replaced comma for a number that is not an amount of money
 */
export function italianDecimal(plain: string, least = 0): string {
  const [whole = "", fraction = ""] = plain.split(".");
  const kept = fraction.replace(/0+$/u, "").padEnd(least, "0");
  const grouped = whole.replace(/\B(?=(?:\d{3})+$)/gu, ".");
  return kept === "" ? grouped : `${grouped},${kept}`;
}

/** An amount as a person types it: Italian notation without the euro sign. */
export const typedAmount = (cents: EuroCents): string => formatEuro(cents).replace("€", "");
