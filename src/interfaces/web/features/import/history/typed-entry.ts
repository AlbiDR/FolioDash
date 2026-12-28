import type { ExcelHistoryEntry, TypedFund } from "../../../../../applications/import/excel-history";
import type { ManualSheetBuilder } from "../../../../../applications/import/import-model";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { typedId } from "../../../../../applications/import/typed-month";
import { manualSource, prepareManualStatement } from "../manual/manual-statement";

/** A month typed by hand as a statement of the list, laid out as a bank file would be. Null while a value is wrong. */
export function typedEntry(
  id: string,
  date: IsoDate,
  typed: readonly TypedFund[],
  buildSheet: ManualSheetBuilder,
): ExcelHistoryEntry | null {
  const prepared = prepareManualStatement(typed);
  const source = manualSource(typed, date, buildSheet);
  if (!prepared.ok || source === null) return null;
  return {
    id,
    fileName: "Typed by you",
    date,
    selected: true,
    dayGiven: true,
    typed,
    sheet: {
      name: source.sheetName,
      raw: source.sheet,
      outcome: { ok: true, statement: prepared.statement },
    },
  };
}

/** The list once a fund typed by its name is known to be the one the bank lists under this ISIN. */
export function withIsin<Entry extends ExcelHistoryEntry>(
  entries: readonly Entry[],
  fund: string,
  isin: string,
  buildSheet: ManualSheetBuilder,
): readonly Entry[] {
  return entries.map((entry) => {
    const date = entry.date as IsoDate;
    if (entry.typed?.some((typed) => typedId(typed) === fund) !== true) return entry;
    const typed = entry.typed.map((item) => (typedId(item) === fund ? { ...item, isin } : item));
    return { ...entry, ...typedEntry(entry.id, date, typed, buildSheet) };
  });
}
