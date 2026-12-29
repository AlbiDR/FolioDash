import { useRef, useState } from "preact/hooks";
import type { CheckResult, RecordResult, RemoteSave, StatementChange } from "../../../applications/import/import-model";
import { isUncertainSave } from "../../../applications/session/uncertain-save";
import type { LedgerState } from "../../../core/portfolio/ledger";
import { type CheckProblem, type SaveProblem, saveText } from "./save-text";
import { type SentSave, useSaveCheck } from "./use-save-check";
import { useReportedLock } from "../shared/hooks/use-reported-lock";

/** A change that needs no new values. A replacement is reviewed and saved like any other statement. */
type ButtonChange = Exclude<StatementChange, { readonly kind: "replace" }>;

type ChangeState =
  | { readonly name: "idle" }
  | { readonly name: "saving" }
  /** It stays while it is checked, with the button that was pressed. */
  | { readonly name: "answered"; readonly answer: SaveProblem | CheckProblem; readonly checking?: boolean };

/**
 * Deleting or correcting a saved statement, or putting one back: sent once, and only checked while its outcome is
 * unknown.
 *
 * @catalogue Messages and status
 * @instead a screen's own sending of a change to a saved statement
 */
export function useStatementChange(screen: {
  readonly ledger: LedgerState;
  readonly save: RemoteSave;
  readonly workbookId: string | undefined;
  readonly onRecord: (next: LedgerState) => void;
  readonly onLock: ((locked: boolean) => void) | undefined;
}) {
  const [state, setState] = useState<ChangeState>({ name: "idle" });
  // The command is kept for the same change to the same history, so pressing again cannot record it twice.
  const [sent, setSent] = useState<(SentSave & { readonly subject: string }) | null>(null);
  const inFlight = useRef(false);
  const { check } = useSaveCheck({
    save: screen.save,
    workbookId: screen.workbookId,
    sent,
  });
  const checking = state.name === "answered" && state.checking === true;
  const locked = state.name === "saving" || (state.name === "answered" && isUncertainSave(state.answer));
  useReportedLock(locked, screen.onLock);

  function settle(answer: RecordResult | CheckResult): void {
    if (answer.status === "recorded") {
      setSent(null);
      setState({ name: "idle" });
      screen.onRecord(answer.ledger);
      return;
    }
    if (!isUncertainSave(answer)) setSent(null);
    setState({ name: "answered", answer });
  }

  async function change(made: ButtonChange): Promise<void> {
    const revise = screen.save.revise?.bind(screen.save);
    if (revise === undefined || inFlight.current || locked) return;
    inFlight.current = true;
    // Every word of the change is part of it: a second correction with other amounts is another command.
    const subject = `${JSON.stringify(made)} ${screen.ledger.revision}`;
    const commandId = sent?.subject === subject ? sent.commandId : screen.save.newCommandId();
    setSent({ commandId, workbookId: screen.workbookId, subject });
    setState({ name: "saving" });
    try {
      settle(await revise(made, commandId, screen.ledger.revision));
    } catch {
      setState({
        name: "answered",
        answer: { status: "unknown", message: saveText.statement.lost },
      });
    } finally {
      inFlight.current = false;
    }
  }

  /** Forgets a settled answer, so it does not stand beside the next change. An uncertain one stays. */
  function clear(): void {
    if (!locked) setState({ name: "idle" });
  }

  function checkChange(): void {
    setState((now) => (now.name === "answered" ? { ...now, checking: true } : now));
    void check(saveText.statement.notChecked, settle);
  }

  return {
    change,
    clear,
    locked,
    saving: state.name === "saving" || checking,
    checking,
    answer: state.name === "answered" ? state.answer : null,
    checkChange,
  };
}
