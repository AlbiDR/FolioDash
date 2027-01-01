import { calendarMonths } from "../../statements/statement-labels";
import { type IsoDate, monthStart } from "../../values/iso-date";
import { type EuroCents, ZERO_CENTS, addCents, subtractCents } from "../../values/money";
import type { HoldingAction, LedgerState } from "../ledger";

/**
 * Money that one statement records into or out of one fund, or on the first one what each fund had been given until then
 * (`opening`), which can be below zero where more had been taken out than put in. A statement knows the amounts and not what they were for: a
 * switch counts in both funds, and a payout is saved as a sale is. So an entry says paid or received, never bought or sold.
 */
export interface FundEntry {
  readonly isin: string;
  readonly name: string;
  /** The statement that records it; the day the money moved is not known. */
  readonly date: IsoDate;
  /** The first day of the calendar month it counts in, the same as in every month's figures (FD-046, calendarMonths). */
  readonly month: IsoDate;
  readonly direction: "opening" | "paid" | "received";
  readonly cents: EuroCents;
  /** What happened to the fund on that statement. */
  readonly action: HoldingAction;
}

/** Every amount the statements record, oldest first and from what the first one opens with, the funds of one statement in the order of the ledger. */
export function fundEntries(state: LedgerState): readonly FundEntry[] {
  const months = calendarMonths(state.snapshots.map((snapshot) => snapshot.date));
  return state.snapshots.flatMap(({ date, holdings }, index) => {
    const month = monthStart(months[index] ?? Number.NaN) ?? date;
    return state.funds.flatMap(({ isin, name }): FundEntry[] => {
      const holding = holdings[isin];
      if (holding === undefined) return [];
      const entry = { isin, name, date, month, action: holding.action };
      // Net invested on the first statement holds everything until then, so nothing beside it is counted again.
      if (index === 0)
        return holding.netInvested === 0 ? [] : [{ ...entry, direction: "opening", cents: holding.netInvested }];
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
  readonly opening: EuroCents | null;
  readonly paid: EuroCents | null;
  readonly received: EuroCents | null;
  /** What was there at the start and was paid, less what was received: with every entry, the latest net invested. */
  readonly change: EuroCents | null;
}

/**
 * What entries add up to. A sum that cannot be exact is null. Every entry together is the latest net invested, because a
 * statement is saved only when its money explains it (validateLedger).
 */
export function fundEntryTotals(entries: readonly FundEntry[]): FundEntryTotals {
  const of = (direction: FundEntry["direction"]): EuroCents | null =>
    sum(entries.filter((entry) => entry.direction === direction).map((entry) => entry.cents));
  const [opening, paid, received] = [of("opening"), of("paid"), of("received")];
  const put = opening === null || paid === null ? null : addCents(opening, paid);
  return { opening, paid, received, change: put === null || received === null ? null : subtractCents(put, received) };
}
