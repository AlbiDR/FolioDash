import { fundIdFor } from "../../../../../core/values/isin";
import { isSafeFundName } from "../../../../../core/portfolio/ledger";
import {
  addCents,
  type EuroCents,
  formatEuro,
  parseItalianAmount,
  toEuroCents,
  ZERO_CENTS,
} from "../../../../../core/values/money";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { type StatementUnits, sharePrice } from "../../../../../core/portfolio/share-price";
import type { ManualSheetBuilder, ReviewStatement } from "../../../../../applications/import/import-model";
import type { StatementSource } from "../../../../../applications/ledger/ledger-service";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { isUnreadableFigure, plainDecimal } from "../shares/italian-decimal";
import type { SharePosition, SharePositions } from "../shares/share-answers";

export interface ManualRow {
  readonly name: string;
  readonly isin: string;
  readonly amount: string;
  /** Optional, in Italian notation: how many shares are held, and what one cost. Both feed the value per share. */
  readonly shares?: string;
  readonly cost?: string;
  /**
   * The fund's value on the last statement, given only for a fund the portfolio already holds. A blank amount then
   * means "same as last time" and takes this value; without it a blank is an error, and so is a blank anywhere else
   * (earlier history, a new fund). An explicit 0 is always a zero value.
   */
  readonly last?: EuroCents;
}
/**
 * The shares each fund had on the last statement and what one cost, written as a person types them here. An older statement
 * is never used: shares may have been bought or sold since, and nothing here would say so.
 */
export function lastPositions(ledger: LedgerState, statements: readonly StatementUnits[]): SharePositions {
  const latest = ledger.snapshots.at(-1);
  const listed = statements.find((statement) => statement.date === latest?.date);
  if (latest === undefined || listed === undefined) return {};
  const asTyped = (text: string | undefined): string | null => {
    const typed = text?.replace(".", ",");
    return plainDecimal(typed) === null ? null : (typed ?? null);
  };
  const positions: Record<string, SharePosition> = {};
  for (const isin of Object.keys(latest.holdings))
    positions[isin] = { shares: asTyped(listed.units[isin]), cost: asTyped(listed.costs?.[isin]) };
  return positions;
}

/** The shares and cost typed for each fund, null where the box was left empty. */
export function typedPositions(rows: readonly ManualRow[]): SharePositions {
  const typed = (text: string | undefined): string | null => (plainDecimal(text) === null ? null : (text ?? null));
  const positions: Record<string, SharePosition> = {};
  for (const row of rows) {
    const isin = fundIdFor(row.isin, row.name);
    if (isin !== null) positions[isin] = { shares: typed(row.shares), cost: typed(row.cost) };
  }
  return positions;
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
    isin: fundIdFor(row.isin, row.name) === null,
    amount: !unchanged && (amount === null || amount < 0),
    shares: isUnreadableFigure(row.shares),
    cost: isUnreadableFigure(row.cost),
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
      name = row.name.trim(),
      isin = fundIdFor(row.isin, name),
      same = row.last !== undefined && row.amount.trim() === "",
      amount = same ? (row.last ?? null) : parseItalianAmount(row.amount);
    if (isin === null) errors.push(`${label}: enter a valid ISIN, including its check digit, or leave it empty.`);
    else if (seen.has(isin))
      errors.push(`${label}: this fund is already listed, with the same ISIN or the same name and no ISIN.`);
    else seen.add(isin);
    if (!isSafeFundName(name)) errors.push(`${label}: enter a valid fund name.`);
    if (amount === null || amount < 0)
      errors.push(
        `${label}: enter a non-negative value in Italian notation, for example 10.000,00. Blank is not zero.`,
      );
    if (isUnreadableFigure(row.shares))
      errors.push(`${label}: the number of shares must be above zero, in Italian notation, for example 12,5.`);
    if (isUnreadableFigure(row.cost))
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
 * source of its own and its value per share is read from it exactly as for a file. The review settles the shares that
 * were left empty (share-answers.ts); a fund worth nothing carries none.
 */
export function manualSource(
  rows: readonly ManualRow[],
  date: IsoDate,
  buildSheet: ManualSheetBuilder,
  positions: SharePositions = typedPositions(rows),
): StatementSource | null {
  const prepared = prepareManualStatement(rows);
  if (!prepared.ok) return null;
  const funds = prepared.statement.funds.map((fund) => {
    const position = fund.marketValue === 0 ? undefined : positions[fund.isin];
    const shares = plainDecimal(position?.shares ?? undefined);
    const cost = plainDecimal(position?.cost ?? undefined);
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

/** A value per share that moves by more than this share of the last one is worth a second look. */
const PRICE_JUMP_LIMIT = 0.4;

export interface PriceJump {
  readonly name: string;
  /** What one share cost on the last statement and what the typed figures make it now, in euros. */
  readonly before: number;
  readonly now: number;
}

function euroPrice(price: number): string {
  const cents = toEuroCents(Math.round(price * 100));
  return cents === null ? "" : formatEuro(cents);
}

/** How a jump reads in the review: the fund, then the two prices. */
export function priceJumpText(jump: PriceJump): string {
  return `${jump.name}: one share moves from ${euroPrice(jump.before)} to ${euroPrice(jump.now)}. Check the number of shares.`;
}

/**
 * The funds whose shares make the value per share jump from the last statement, which is how a mistyped count shows, and
 * how a purchase shows when the count was left as it was. It only compares what can be compared: a fund with no shares, no
 * readable last price (a hand-typed or older statement may list none) or no earlier statement is left out. It warns and
 * never blocks.
 */
export function priceJumps(
  rows: readonly ManualRow[],
  date: IsoDate,
  ledger: LedgerState,
  units: readonly StatementUnits[],
): PriceJump[] {
  const previous = ledger.snapshots.filter((snapshot) => snapshot.date < date).at(-1);
  const listed = previous === undefined ? undefined : units.find((statement) => statement.date === previous.date);
  if (previous === undefined || listed === undefined) return [];
  return rows.flatMap((row) => {
    const isin = fundIdFor(row.isin, row.name),
      amount = parseItalianAmount(row.amount),
      // Left empty, the count stays what the last statement listed.
      shares = plainDecimal(row.shares) ?? (isin === null ? null : (listed.units[isin] ?? null)),
      held = isin === null ? undefined : previous.holdings[isin];
    if (isin === null || amount === null || shares === null || held === undefined) return [];
    const before = sharePrice(held.value, listed.units[isin]),
      now = sharePrice(amount, shares);
    return before === null || now === null || Math.abs(now / before - 1) <= PRICE_JUMP_LIMIT
      ? []
      : [{ name: row.name.trim(), before, now }];
  });
}
