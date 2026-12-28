import type { LedgerState } from "../../core/portfolio/ledger";
import { fundIdFor } from "../../core/values/isin";
import { type IsoDate, parseIsoDate } from "../../core/values/iso-date";
import type { EuroCents } from "../../core/values/money";
import type { ExcelHistoryEntry } from "./excel-history";

/** A fund that a statement beside the month being typed holds, with what it was worth there. */
export interface KnownFund {
  readonly id: string;
  readonly name: string;
  readonly value: EuroCents;
  readonly on: IsoDate;
}

interface Listed {
  readonly date: IsoDate;
  readonly funds: readonly Omit<KnownFund, "on">[];
}

function statementsOf(ledger: LedgerState, entries: readonly ExcelHistoryEntry[]): readonly Listed[] {
  const names = new Map(ledger.funds.map((fund) => [fund.isin, fund.name]));
  const saved = ledger.snapshots.map(({ date, holdings }) => ({
    date,
    funds: Object.entries(holdings).flatMap(([id, { status, value }]) =>
      status === "active" ? [{ id, name: names.get(id) ?? id, value }] : [],
    ),
  }));
  const added = entries.flatMap(({ selected, doubt, date: day, sheet: { outcome } }) => {
    const date = parseIsoDate(day);
    return !selected || doubt != null || date === null || !outcome.ok
      ? []
      : [
          {
            date,
            funds: outcome.statement.funds.map(({ isin, name, marketValue: value }) => ({
              id: isin,
              name,
              value,
            })),
          },
        ];
  });
  return [...saved, ...added].toSorted((one, other) => one.date.localeCompare(other.date));
}

/**
 * The funds to ask a month's values for: those of the statement before it, then what only the one after it holds, saved
 * or in the list. Without a day they are those of the latest.
 */
export function fundsBeside(
  ledger: LedgerState,
  entries: readonly ExcelHistoryEntry[],
  date: IsoDate | null,
): readonly KnownFund[] {
  const all = statementsOf(ledger, entries);
  const before = all.findLast((statement) => date === null || statement.date < date);
  const after = date === null ? undefined : all.find((statement) => statement.date > date);
  const funds = new Map<string, KnownFund>();
  for (const { date: on, funds: listed } of [before, after].filter((statement) => statement !== undefined))
    for (const fund of listed) if (!funds.has(fund.id)) funds.set(fund.id, { ...fund, on });
  return [...funds.values()];
}

/** The id of a typed fund, as it is saved: its ISIN, or its name where it has none. */
export const typedId = ({ name, isin }: { readonly name: string; readonly isin: string }): string | null =>
  fundIdFor(isin, name.trim());

/** What is left of an import: a statement that was saved meanwhile is no longer part of it. */
export function stillToAdd(entries: readonly ExcelHistoryEntry[], ledger: LedgerState): readonly ExcelHistoryEntry[] {
  return entries.filter(
    ({ date, sheet: { outcome } }) =>
      !ledger.snapshots.some(
        (snapshot) =>
          snapshot.date === date && outcome.ok && outcome.statement.fundsSubtotal === snapshot.fundsSubtotal,
      ),
  );
}
