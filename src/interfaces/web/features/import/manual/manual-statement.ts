import { parseIsin } from "../../../../../core/values/isin";
import { isSafeFundName } from "../../../../../core/portfolio/ledger";
import { addCents, type EuroCents, parseItalianAmount, ZERO_CENTS } from "../../../../../core/values/money";
import type { ReviewStatement } from "../../../../../applications/import/import-model";

export interface ManualRow {
  readonly name: string;
  readonly isin: string;
  readonly amount: string;
  /**
   * The fund's value on the last statement, given only for a fund the portfolio already holds. A blank amount then
   * means "same as last time" and takes this value; without it a blank is an error, and so is a blank anywhere else
   * (earlier history, a new fund). An explicit 0 is always a zero value.
   */
  readonly last?: EuroCents;
}
/** Which parts of one fund cannot be used as typed, so each is marked where it was typed. */
export function wrongParts(row: ManualRow): {
  readonly name: boolean;
  readonly isin: boolean;
  readonly amount: boolean;
} {
  const amount = parseItalianAmount(row.amount);
  const unchanged = row.last !== undefined && row.amount.trim() === "";
  return {
    name: !isSafeFundName(row.name.trim()),
    isin: parseIsin(row.isin) === null,
    amount: !unchanged && (amount === null || amount < 0),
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
