import { type EuroCents, bareFigure, formatEuro, typedFigure } from "../../../../core/values/money";
import { groupThousands } from "../../../../core/values/signs";

const DECIMALS = 6;

/**
 * A count or a price as a person types it (`12,5`, `12.5`, `1˙234,5678`) as plain decimal text (`1234.5678`), or null
 * when it is not a number above zero with at most six decimals.
 */
export function plainDecimal(typed: string | undefined): string | null {
  const figure = typedFigure(typed ?? "");
  if (figure === null || figure.sign === "-" || figure.fraction.length > DECIMALS) return null;
  if (bareFigure(typed ?? "").startsWith("+")) return null;
  const whole = figure.whole.replace(/^0+(?=\d)/u, "");
  const text = figure.fraction === "" ? whole : `${whole}.${figure.fraction}`;
  return /[1-9]/u.test(text) ? text : null;
}

/** An optional figure is fine when empty or readable; it is wrong only when something unreadable was typed. */
export function isUnreadableFigure(typed: string | undefined): boolean {
  return (typed ?? "").trim() !== "" && plainDecimal(typed) === null;
}

/** What is wrong with a figure `isUnreadableFigure` refuses, in words that say what to type instead. */
export function figureProblem(typed: string, example: string, what: "a number" | "an amount"): string {
  const figure = typedFigure(typed);
  if (figure !== null && figure.fraction.length > DECIMALS) return `Use up to six decimals, for example ${example}.`;
  if (figure === null && /\d[.,].*[.,]/u.test(typed)) return `Type it without thousands marks, for example ${example}.`;
  return `Enter ${what} above zero, for example ${example}.`;
}

/**
 * Plain decimal text (`1234.50`) as the app shows it (`1˙234,5`), with no more decimals than it needs, or `least`: a share
 * count, or what one share costs.
 *
 * @catalogue Amounts and privacy
 * @instead `toLocaleString` or a replaced comma for a number that is not an amount of money
 */
export function italianDecimal(plain: string, least = 0): string {
  const [whole = "", fraction = ""] = plain.split(".");
  const kept = fraction.replace(/0+$/u, "").padEnd(least, "0");
  const grouped = groupThousands(whole);
  return kept === "" ? grouped : `${grouped},${kept}`;
}

/** An amount as it stands in a field: as the app shows it, without the euro sign. */
export const typedAmount = (cents: EuroCents): string => formatEuro(cents).replace("€", "");
