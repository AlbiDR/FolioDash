import { useRef, useState } from "preact/hooks";
import type { ConnectOutcome } from "../../../../applications/session/session-model";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import {
  type Message,
  UNCONFIRMED,
  describeConnect,
  describeRestore,
  describeTidy,
  describeVerify,
} from "./account-text";
import type { AccountViewProps } from "./account-types";
import { saveText } from "../../presentation/save-text";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";

type ActionKind = "connect" | "sync" | "restore" | "restore-history" | "verify" | "tidy";

/** The state and actions of the account screen. The sections only draw what this returns. */
export function useAccountController(props: AccountViewProps) {
  const { state, actions } = props;
  const { busy: running, run: runOnce } = usePendingAction();
  // Which action runs, or ran last, so that its own button can say so.
  const [started, setStarted] = useState<ActionKind>("connect");
  const pending = running ? started : null;
  const [uncertainRecovery, setUncertainRecovery] = useState<string | null>(null);
  const pendingChange = uncertainRecovery ?? state.pendingRevision ?? null;
  const busy = pending !== null || pendingChange !== null;
  const forgetButton = useRef<HTMLButtonElement>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const connectionHeading = useRef<HTMLHeadingElement>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const [checkMessage, setCheckMessage] = useState<Message | null>(null);
  const [tidyMessage, setTidyMessage] = useState<Message | null>(null);
  const [confirmRestore, setConfirmRestore] = useState(false);
  const [confirmHistoryRestore, setConfirmHistoryRestore] = useState(false);
  const [historyRestoreMessage, setHistoryRestoreMessage] = useState<Message | null>(null);
  const [confirmForget, setConfirmForget] = useState(false);
  const [clientText, setClientText] = useState("");
  const [clientError, setClientError] = useState(false);

  async function start(kind: ActionKind, action: () => Promise<void>): Promise<void> {
    await runOnce(() => {
      setStarted(kind);
      return action();
    });
  }

  async function run(action: () => Promise<ConnectOutcome>, kind: "connect" | "sync"): Promise<void> {
    if (busy) return;
    await start(kind, async () => {
      setMessage(null);
      try {
        const outcome = await action();
        setMessage(outcome.status === "superseded" ? null : describeConnect(outcome));
      } catch {
        setMessage(UNCONFIRMED);
      }
    });
  }

  async function restore(): Promise<void> {
    if (busy) return;
    await start("restore", async () => {
      setMessage(null);
      try {
        const outcome = await actions.restore();
        const described = describeRestore(outcome);
        // A restore never carries checkpoints over, and it should not seem to: say where they stayed.
        setMessage(
          outcome.status === "restored" && (props.checkpointCount ?? 0) > 0
            ? {
                ...described,
                body: `${described.body} ${saveText.deviceRestore.checkpointsStay}`,
              }
            : described,
        );
        setConfirmRestore(false);
      } catch {
        setMessage(UNCONFIRMED);
      }
    });
  }

  async function restoreHistory(): Promise<void> {
    const save = props.revisionSave;
    const recoverRevision = save?.recoverRevision?.bind(save);
    const { workbook, recoveryTarget } = state;
    if (
      busy ||
      !confirmHistoryRestore ||
      workbook === null ||
      recoveryTarget == null ||
      save === undefined ||
      recoverRevision === undefined
    )
      return;
    await start("restore-history", async () => {
      const id = save.newCommandId();
      setHistoryRestoreMessage(null);
      try {
        const result = await recoverRevision(recoveryTarget, id, state.ledger.revision, workbook.id);
        if (result.status === "recorded") {
          setConfirmHistoryRestore(false);
          setHistoryRestoreMessage({
            good: true,
            title: saveText.previousHistory.title[result.status],
            body: saveText.previousHistory.text(result),
          });
        } else if (isUncertainSave(result)) {
          setUncertainRecovery(id);
          setHistoryRestoreMessage({
            good: false,
            title: saveText.previousHistory.title[result.status],
            body: saveText.previousHistory.text(result),
          });
        } else
          setHistoryRestoreMessage({
            good: false,
            title: saveText.previousHistory.title[result.status],
            body: saveText.previousHistory.text(result),
          });
      } catch {
        setUncertainRecovery(id);
        setHistoryRestoreMessage({
          good: false,
          title: saveText.previousHistory.title.unknown,
          body: saveText.previousHistory.lost,
        });
      }
    });
  }

  async function checkHistoryRestore(): Promise<void> {
    const save = props.revisionSave;
    const { workbook } = state;
    if (pendingChange === null || save === undefined || workbook === null || pending !== null) return;
    await start("restore-history", async () => {
      try {
        const result = await save.check(pendingChange, workbook.id);
        if (result.status === "recorded") {
          setUncertainRecovery(null);
          setConfirmHistoryRestore(false);
          setHistoryRestoreMessage({
            good: true,
            title: saveText.previousHistory.checkedTitle[result.status],
            body: saveText.previousHistory.checked(result),
          });
        } else if (result.status === "not-recorded") {
          setUncertainRecovery(null);
          setHistoryRestoreMessage({
            good: false,
            title: saveText.previousHistory.checkedTitle[result.status],
            body: saveText.previousHistory.checked(result),
          });
        } else
          setHistoryRestoreMessage({
            good: false,
            title: saveText.previousHistory.checkedTitle[result.status],
            body: saveText.previousHistory.checked(result),
          });
      } catch {
        setHistoryRestoreMessage({
          good: false,
          title: saveText.previousHistory.checkedTitle["cannot-tell"],
          body: saveText.previousHistory.notChecked,
        });
      }
    });
  }

  async function verify(): Promise<void> {
    if (busy) return;
    await start("verify", async () => {
      setCheckMessage(null);
      try {
        setCheckMessage(describeVerify(await actions.verify()));
      } catch {
        setCheckMessage(UNCONFIRMED);
      }
    });
  }

  async function tidy(): Promise<void> {
    if (busy) return;
    await start("tidy", async () => {
      setTidyMessage(null);
      try {
        setTidyMessage(describeTidy(await actions.tidy()));
      } catch {
        setTidyMessage(UNCONFIRMED);
      }
    });
  }

  const signedOut = state.mode === "signed-out";
  const statements = state.ledger.snapshots.length;
  const canRestore =
    (state.sheet === "missing" || state.sheet === "emptied") && (statements > 0 || (props.expenseCommands ?? 0) > 0);
  return {
    state,
    actions,
    pending,
    pendingChange,
    busy,
    forgetButton,
    keepButton,
    connectionHeading,
    message,
    setMessage,
    checkMessage,
    tidyMessage,
    confirmRestore,
    setConfirmRestore,
    confirmHistoryRestore,
    setConfirmHistoryRestore,
    historyRestoreMessage,
    confirmForget,
    setConfirmForget,
    clientText,
    setClientText,
    clientError,
    setClientError,
    run,
    restore,
    restoreHistory,
    checkHistoryRestore,
    verify,
    tidy,
    signedOut,
    statements,
    canRestore,
  };
}

/** What each section of the screen receives: the screen props and the controller's state and actions. */
export interface AccountShared {
  readonly props: AccountViewProps;
  readonly x: ReturnType<typeof useAccountController>;
}
