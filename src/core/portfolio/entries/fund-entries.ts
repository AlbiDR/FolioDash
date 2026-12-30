import { reportingMonths } from "../../statements/statement-labels";
import { type IsoDate, monthStart } from "../../values/iso-date";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../../values/money";
import type { HoldingAction, LedgerState } from "../ledger";

/**
 * Money that one statement records into or out of one fund. A statement knows the amounts and not what they were for: a
 * switch counts in both funds, and a payout is saved as a sale is. So an entry says paid or received, never bought or sold.
 */
export interface FundEntry {
  readonly isin: string;
  readonly name: string;
  /** The statement that records it; the day the money moved is not known. */
  readonly date: IsoDate;
  /** The first day of the month the statement is reported in, the same month as everywhere else (reportingMonths). */
  readonly month: IsoDate;
  readonly direction: "paid" | "received";
  readonly cents: EuroCents;
  /** What happened to the fund on that statement. */
  readonly action: HoldingAction;
}

/** Every amount the statements record, oldest first, the funds of one statement in the order of the ledger. */
export function fundEntries(state: LedgerState): readonly FundEntry[] {
  const months = reportingMonths(state.snapshots.map((snapshot) => snapshot.date));
  return state.snapshots.flatMap(({ date, holdings }, index) => {
    const month = monthStart(months[index] ?? Number.NaN) ?? date;
    return state.funds.flatMap(({ isin, name }): FundEntry[] => {
      const holding = holdings[isin];
      if (holding === undefined) return [];
      const entry = { isin, name, date, month, action: holding.action };
      return [
        ...(holding.moneyIn > 0 ? [{ ...entry, direction: "paid", cents: holding.moneyIn } as const] : []),
        ...(holding.moneyOut > 0 ? [{ ...entry, direction: "received", cents: holding.moneyOut } as const] : []),
      ];
    });
  });
}

function sum(values: readonly EuroCents[]): EuroCents | null {
  return values.reduce<EuroCents | null>(
    (total, value) => (total === null ? null : addCents(total, value)),
    ZERO_CENTS,
  );
}

export interface FundEntryTotals {
  readonly paid: EuroCents | null;
  readonly received: EuroCents | null;
  /** Paid less received: how far these entries moved net invested. */
  readonly change: EuroCents | null;
}

/** What entries add up to. A sum that cannot be exact is null. */
export function fundEntryTotals(entries: readonly FundEntry[]): FundEntryTotals {
  const of = (direction: FundEntry["direction"]): EuroCents | null =>
    sum(entries.filter((entry) => entry.direction === direction).map((entry) => entry.cents));
  const [paid, received] = [of("paid"), of("received")];
  return { paid, received, change: paid === null || received === null ? null : subtractCents(paid, received) };
}

/**
 * The net invested the first statement opens with. With every entry's change added it is the latest net invested, because
 * a statement is saved only when its money explains it (validateLedger).
 */
export function openingInvested(state: LedgerState): EuroCents | null {
  return sum(Object.values(state.snapshots[0]?.holdings ?? {}).map((holding) => holding.netInvested));
}
