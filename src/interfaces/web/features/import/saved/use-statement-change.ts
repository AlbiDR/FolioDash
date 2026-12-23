import { useRef, useState } from "preact/hooks";
import type {
  CheckResult,
  RecordResult,
  RemoteSave,
  StatementChange,
} from "../../../../../applications/import/import-model";
import { isUncertainSave } from "../../../../../applications/session/uncertain-save";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import { type CheckProblem, type SaveProblem, saveText } from "../../../presentation/save-text";
import { type SentSave, useSaveCheck } from "../../../presentation/use-save-check";
import { useReportedLock } from "../../../shared/hooks/use-reported-lock";

/** A change that needs no new values. A replacement is reviewed and saved like any other statement. */
type ButtonChange = Exclude<StatementChange, { readonly kind: "replace" }>;

type ChangeState =
  | { readonly name: "idle" }
  | { readonly name: "saving"; readonly checking?: boolean }
  | { readonly name: "answered"; readonly answer: SaveProblem | CheckProblem };

/** Deleting a saved statement, or putting one back: sent once, and only checked while its outcome is unknown. */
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
    const subject = `${made.kind} ${made.kind === "remove" ? made.of : ""} ${screen.ledger.revision}`;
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

  function checkChange(): void {
    setState({ name: "saving", checking: true });
    void check(saveText.statement.notChecked, settle);
  }

  return {
    change,
    locked,
    saving: state.name === "saving",
    checking: state.name === "saving" && state.checking === true,
    answer: state.name === "answered" ? state.answer : null,
    checkChange,
  };
}
