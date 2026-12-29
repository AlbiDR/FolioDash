import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import type {
  CheckResult,
  RecordRequest,
  RecordResult,
  RemoteSave,
} from "../../../../../applications/import/import-model";
import { isUncertainSave } from "../../../../../applications/session/uncertain-save";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { SaveOutcome, type SaveToExplain } from "../../../presentation/save-outcome";
import { type CheckProblem, type SaveProblem, saveText } from "../../../presentation/save-text";
import { type SentSave, useSaveCheck } from "../../../presentation/use-save-check";
import { IssueList } from "../../../shared/controls/issue-list";
import { LiveStatus } from "../../../shared/controls/live-status";
import { useReportedLock } from "../../../shared/hooks/use-reported-lock";

type SaveState =
  | { readonly name: "idle" }
  | { readonly name: "saving"; readonly checking?: boolean }
  /**
   * The save, or a check of it, was answered, and the answer still has to be explained. It stays while it is checked, with
   * the button that was pressed.
   */
  | { readonly name: "answered"; readonly answer: SaveProblem | CheckProblem; readonly checking?: boolean };

/** The notice for an answer. A rejection lists its reasons. */
function explain(answer: SaveProblem | CheckProblem): SaveToExplain<SaveProblem | CheckProblem> {
  const { statement } = saveText;
  const [title, text] =
    answer.status === "not-recorded" || answer.status === "cannot-tell"
      ? [statement.checkedTitle[answer.status], statement.checked(answer)]
      : [statement.title[answer.status], statement.text(answer)];
  return {
    answer,
    title,
    words: (
      <>
        <p>{text}</p>
        {answer.status === "rejected" && <IssueList items={answer.messages} />}
      </>
    ),
  };
}

export interface StatementSave {
  /** A save, or the check of one, is running. */
  readonly busy: boolean;
  /** Nothing may be changed or sent: a save is running, or nobody can say yet whether it arrived. */
  readonly locked: boolean;
  /** The spreadsheet holds something newer than these answers were given for. */
  readonly stale: boolean;
  readonly busyLabel: string;
  /** Sends one statement. It does nothing while another is on its way or its outcome is unknown. */
  readonly send: (request: RecordRequest) => Promise<void>;
  /** What is happening to the save and how it ended, for the foot of the step. */
  readonly outcome: JSX.Element;
}

/**
 * Saves one reviewed statement to the connected spreadsheet, whichever way it was entered, and explains the answer. An
 * unknown outcome is only ever checked, never sent again.
 */
export function useStatementSave(props: {
  readonly save: RemoteSave | undefined;
  /** The spreadsheet connected now. A save keeps the one it was sent to, so a check never looks in another. */
  readonly workbookId: string | undefined;
  readonly ledger: LedgerState;
  readonly onRecord: (next: LedgerState) => void;
  readonly onSaveLock: ((locked: boolean) => void) | undefined;
}): StatementSave {
  const [saving, setSaving] = useState<SaveState>({ name: "idle" });
  const inFlight = useRef(false);
  const checking = saving.name !== "idle" && saving.checking === true;
  const busy = saving.name === "saving" || checking;
  const locked = busy || (saving.name === "answered" && isUncertainSave(saving.answer));
  useReportedLock(locked, props.onSaveLock);
  // One id per user action. It is kept across a failed attempt so a retry cannot be recorded twice.
  const [sent, setSent] = useState<SentSave | null>(null);
  const { check } = useSaveCheck({ save: props.save, workbookId: props.workbookId, sent });

  function settle(answer: RecordResult | CheckResult): void {
    switch (answer.status) {
      case "recorded":
        // Nothing is left to explain, and nothing more may be sent from here.
        setSaving((now) => ({ name: "saving", checking: now.name === "answered" && now.checking === true }));
        props.onRecord(answer.ledger);
        return;
      // This command is over: what is sent next is a new save with an id of its own.
      case "stale":
      case "rejected":
      case "damaged":
      case "not-recorded":
        setSent(null);
        setSaving({ name: "answered", answer });
        return;
      case "not-saved":
      case "saved-not-reloaded":
      case "unknown":
      case "cannot-tell":
        setSaving({ name: "answered", answer });
        return;
    }
  }

  async function send(request: RecordRequest): Promise<void> {
    const { save } = props;
    if (save === undefined || inFlight.current || locked) return;
    inFlight.current = true;
    const id = sent?.commandId ?? save.newCommandId();
    setSent({ commandId: id, workbookId: props.workbookId });
    setSaving({ name: "saving" });
    try {
      settle(await save.record(request, id, props.ledger.revision));
    } catch {
      setSaving({ name: "answered", answer: { status: "unknown", message: saveText.statement.lost } });
    } finally {
      inFlight.current = false;
    }
  }

  function checkSave(): void {
    if (sent === null) return;
    setSaving((now) => (now.name === "answered" ? { ...now, checking: true } : now));
    void check(saveText.statement.notChecked, settle);
  }

  return {
    busy,
    locked,
    stale: saving.name === "answered" && saving.answer.status === "stale",
    busyLabel: checking ? "Checking the save…" : "Saving statement…",
    send,
    outcome: (
      <>
        {/* The button that was pressed shows it, so on the page nothing comes and goes for it. */}
        <LiveStatus as="div" hidden>
          {busy && <p>{checking ? "Checking your spreadsheet without writing…" : "Saving to your spreadsheet…"}</p>}
        </LiveStatus>
        <SaveOutcome
          level={4}
          outcome={saving.name === "answered" ? explain(saving.answer) : null}
          check={props.save === undefined ? undefined : { onCheck: checkSave, checking }}
        />
      </>
    ),
  };
}
