import { interpretFideuramSheet } from "../../../../adapters/fideuram/fideuram-layout";
import type { ImportDraft } from "../../../../applications/import/import-draft";
import type { ReviewedSheet } from "../../../../applications/import/import-model";
import type { RawSheet } from "../../../../core/statements/raw-sheet";
import { dateInName } from "../../../../core/statements/statement-date-doubt";
import { listedShares } from "./interpret-statement";

/** One sheet as today's reader reads it. Null when it is no list of holdings at all. */
export function reviewSheet(name: string, raw: RawSheet): ReviewedSheet | null {
  const interpreted = interpretFideuramSheet(raw);
  if (!interpreted.ok && interpreted.issues.every((issue) => issue.code === "layout-not-found")) return null;
  return {
    name,
    dateCandidate: dateInName(name),
    raw,
    outcome: interpreted.ok
      ? {
          ok: true,
          statement: {
            funds: interpreted.statement.funds.map(({ isin, name: fund, marketValue }) => ({
              isin,
              name: fund,
              marketValue,
            })),
            fundsSubtotal: interpreted.statement.fundsSubtotal,
            categories: interpreted.statement.categories,
            total: interpreted.statement.total,
            adjustments: interpreted.statement.adjustments,
            shares: listedShares(interpreted.statement.funds),
          },
        }
      : { ok: false, issues: interpreted.issues },
  };
}

/**
 * An unfinished import with every bank file read again from its own cells: the app may have been updated since, and what
 * an older reader made of them is never saved.
 */
export function readAgain(draft: ImportDraft | null): ImportDraft | null {
  if (draft === null) return null;
  const entries = draft.entries.flatMap((entry) => {
    const sheet = entry.typed === undefined ? reviewSheet(entry.sheet.name, entry.sheet.raw) : entry.sheet;
    return sheet === null ? [] : [{ ...entry, sheet }];
  });
  return entries.length === draft.entries.length ? { ...draft, entries } : null;
}
