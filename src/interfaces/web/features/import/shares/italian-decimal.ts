import { bareFigure } from "../../../../../core/values/money";

const ITALIAN_DECIMAL = /^(\d{1,3}(?:(?:\.\d{3})+|(?: \d{3})+)|\d+)(?:,(\d{1,6}))?$/u;

/** Italian notation (`1.234,5678`) as plain decimal text (`1234.5678`), or null when it is not a number above zero. */
export function plainDecimal(typed: string | undefined): string | null {
  const match = ITALIAN_DECIMAL.exec(bareFigure(typed ?? ""));
  if (match === null) return null;
  const whole = (match[1] ?? "").replace(/[. ]/gu, "");
  const text = match[2] === undefined ? whole : `${whole}.${match[2]}`;
  return /[1-9]/u.test(text) ? text : null;
}

/** An optional figure is fine when empty or readable; it is wrong only when something unreadable was typed. */
export function isUnreadableFigure(typed: string | undefined): boolean {
  return (typed ?? "").trim() !== "" && plainDecimal(typed) === null;
}
