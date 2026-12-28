import { useLayoutEffect, useState } from "preact/hooks";
import {
  type ExcelHistoryReview,
  inDateOrder,
  nextRound,
  prepareExcelHistory,
} from "../../../../../applications/import/excel-history";
import type { ImportDraft, ImportDrafts } from "../../../../../applications/import/import-draft";
import type { ImportFile, ImportPreparer } from "../../../../../applications/import/import-model";
import { stillToAdd } from "../../../../../applications/import/typed-month";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { Typing } from "../excel-history-types";
import type { ImportPhase } from "../steps/import-phase";

export const NOTHING_FOUND: ExcelHistoryReview = {
  entries: [],
  setAside: [],
  problems: [],
};

/** The list as it opens: what is given, together with what an unfinished import still holds. */
export function listPhase(
  { entries, setAside, problems }: ExcelHistoryReview,
  kept: ImportDraft | null,
  typing?: Typing,
): ImportPhase {
  return {
    name: "batch",
    review: {
      entries: inDateOrder([...(kept?.entries ?? []), ...entries]),
      setAside: [...(kept?.setAside ?? []), ...setAside],
      problems,
    },
    // What is added is looked at in the list first.
    resumed:
      kept === null
        ? undefined
        : {
            answers: kept.answers,
            asking: kept.asking && entries.length === 0 && typing === undefined,
          },
    typing,
  };
}

/** What an unfinished import of this device still holds, and the ways to read files into it and to be rid of it. */
export function useUnfinished(
  drafts: ImportDrafts | undefined,
  workbookId: string | undefined,
  ledger: LedgerState,
  /** The ways in are on screen, so it is offered. It is read again whenever they come back. */
  offered: boolean,
): {
  readonly shown: ImportDraft | null;
  readonly read: () => ImportDraft | null;
  readonly discard: () => void;
  readonly files: (files: readonly ImportFile[], prepare: ImportPreparer) => Promise<ImportPhase>;
} {
  const read = (): ImportDraft | null => {
    const draft = drafts?.load(workbookId) ?? null;
    if (draft === null) return null;
    const entries = stillToAdd(draft.entries, ledger);
    return entries.length === 0 ? null : { ...draft, entries };
  };
  const [shown, setShown] = useState(() => (offered ? read() : null));
  // Read once the list has left, which writes down the last of it as it goes.
  useLayoutEffect(() => {
    setShown(offered ? read() : null);
  }, [offered, drafts, workbookId, ledger]);
  return {
    shown,
    read,
    discard: () => {
      drafts?.clear();
      setShown(null);
    },
    files: async (files, prepare) => {
      const kept = read();
      return listPhase(await prepareExcelHistory(files, prepare, nextRound(kept?.entries ?? [])), kept);
    },
  };
}
