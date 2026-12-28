import type { JSX } from "preact";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { TypedStatementDraft, TypedStatementDrafts } from "../../../../../applications/import/import-draft";
import { Button } from "../../../shared/controls/actions/button";
import { Notice } from "../../../shared/controls/notice";
import type { ManualDraft } from "./manual-path";

/**
 * The entry this device kept, if it still says something: it was typed after the statement that is the latest now. Once
 * another statement was saved, its answers are about the wrong time, and it may be that very statement.
 */
export function keptEntry(
  drafts: TypedStatementDrafts | undefined,
  workbookId: string | undefined,
  ledger: LedgerState,
): (TypedStatementDraft & { readonly draft: ManualDraft }) | null {
  const kept = drafts?.load(workbookId) ?? null;
  if (kept === null || kept.after !== (ledger.snapshots.at(-1)?.date ?? null)) return null;
  return { ...kept, draft: kept.draft as ManualDraft };
}

/** Says that what is on the page was typed before, with the way to be rid of it. */
export function KeptEntryNotice(props: { readonly onStartOver: () => void }): JSX.Element {
  return (
    <Notice
      tone="info"
      role="static"
      title="This is what you typed before"
      action={
        <Button level="quiet" onClick={props.onStartOver}>
          Start over
        </Button>
      }
    >
      <p>It is not saved yet. Go on from here, or start over with nothing filled in.</p>
    </Notice>
  );
}
