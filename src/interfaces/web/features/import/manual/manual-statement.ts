import { parseIsin } from "../../../../../core/values/isin";
import { isSafeFundName } from "../../../../../core/portfolio/ledger";
import { addCents, type EuroCents, parseItalianAmount, ZERO_CENTS } from "../../../../../core/values/money";
import type { ManualSheetBuilder, ReviewStatement } from "../../../../../applications/import/import-model";
import type { StatementSource } from "../../../../../applications/ledger/ledger-service";
import type { IsoDate } from "../../../../../core/values/iso-date";

export interface ManualRow {
  readonly name: string;
  readonly isin: string;
  readonly amount: string;
  /** Optional, in Italian notation: how many shares are held, and what one cost. Both feed the price per share. */
  readonly shares?: string;
  readonly cost?: string;
  /**
   * The fund's value on the last statement, given only for a fund the portfolio already holds. A blank amount then
   * means "same as last time" and takes this value; without it a blank is an error, and so is a blank anywhere else
   * (earlier history, a new fund). An explicit 0 is always a zero value.
   */
  readonly last?: EuroCents;
}
const ITALIAN_DECIMAL = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,6}))?$/u;

/** Italian notation (`1.234,5678`) as plain decimal text (`1234.5678`), or null when it is not a number above zero. */
export function plainDecimal(typed: string | undefined): string | null {
  const match = ITALIAN_DECIMAL.exec((typed ?? "").replace(/[\s€]/gu, ""));
  if (match === null) return null;
  const whole = (match[1] ?? "").replaceAll(".", "");
  const text = match[2] === undefined ? whole : `${whole}.${match[2]}`;
  return /[1-9]/u.test(text) ? text : null;
}

/** An optional figure is fine when empty or readable; it is wrong only when something unreadable was typed. */
function optionalWrong(typed: string | undefined): boolean {
  return (typed ?? "").trim() !== "" && plainDecimal(typed) === null;
}

/** Which parts of one fund cannot be used as typed, so each is marked where it was typed. */
export function wrongParts(row: ManualRow): {
  readonly name: boolean;
  readonly isin: boolean;
  readonly amount: boolean;
  readonly shares: boolean;
  readonly cost: boolean;
} {
  const amount = parseItalianAmount(row.amount);
  const unchanged = row.last !== undefined && row.amount.trim() === "";
  return {
    name: !isSafeFundName(row.name.trim()),
    isin: parseIsin(row.isin) === null,
    amount: !unchanged && (amount === null || amount < 0),
    shares: optionalWrong(row.shares),
    cost: optionalWrong(row.cost),
  };
}
export function prepareManualStatement(
  rows: readonly ManualRow[],
):
  | { readonly ok: true; readonly statement: ReviewStatement; readonly carried: readonly string[] }
  | { readonly ok: false; readonly errors: readonly string[] } {
  const errors: string[] = [],
    funds: ReviewStatement["funds"][number][] = [],
    carried: string[] = [],
    seen = new Set<string>();
  let total = ZERO_CENTS;
  rows.forEach((row, index) => {
    const label = `Fund ${String(index + 1)}`,
      isin = parseIsin(row.isin),
      name = row.name.trim(),
      same = row.last !== undefined && row.amount.trim() === "",
      amount = same ? (row.last ?? null) : parseItalianAmount(row.amount);
    if (isin === null) errors.push(`${label}: enter a valid ISIN, including its check digit.`);
    else if (seen.has(isin)) errors.push(`${label}: this ISIN is already listed.`);
    else seen.add(isin);
    if (!isSafeFundName(name)) errors.push(`${label}: enter a valid fund name.`);
    if (amount === null || amount < 0)
      errors.push(
        `${label}: enter a non-negative value in Italian notation, for example 10.000,00. Blank is not zero.`,
      );
    if (optionalWrong(row.shares))
      errors.push(`${label}: the number of shares must be above zero, in Italian notation, for example 12,5.`);
    if (optionalWrong(row.cost))
      errors.push(`${label}: the cost per share must be above zero, in Italian notation, for example 45,67.`);
    if (isin !== null && amount !== null && amount >= 0 && isSafeFundName(name)) {
      const sum = addCents(total, amount);
      if (sum === null) errors.push("The total exceeds the supported amount.");
      else total = sum;
      funds.push({ isin, name, marketValue: amount });
      if (same) carried.push(isin);
    }
  });
  return errors.length
    ? { ok: false, errors }
    : {
        ok: true,
        statement: { funds, fundsSubtotal: total, total: null, categories: [], adjustments: [] },
        carried,
      };
}

/**
 * The same bank-style sheet an Excel import keeps, built from what was typed, so a typed statement is saved with a
 * source of its own and its price per share is read from it exactly as for a file. A fund left at its last value
 * has no new shares to give, so it carries none.
 */
export function manualSource(
  rows: readonly ManualRow[],
  date: IsoDate,
  buildSheet: ManualSheetBuilder,
): StatementSource | null {
  const prepared = prepareManualStatement(rows);
  if (!prepared.ok) return null;
  const funds = prepared.statement.funds.map((fund, index) => {
    const row = rows[index];
    const shares = prepared.carried.includes(fund.isin) ? null : plainDecimal(row?.shares);
    const cost = prepared.carried.includes(fund.isin) ? null : plainDecimal(row?.cost);
    return {
      isin: fund.isin,
      name: fund.name,
      marketValue: fund.marketValue,
      ...(shares === null ? {} : { shares }),
      ...(cost === null ? {} : { cost }),
    };
  });
  return { sheetName: `Manual ${date}`, sheet: buildSheet(funds) };
}
