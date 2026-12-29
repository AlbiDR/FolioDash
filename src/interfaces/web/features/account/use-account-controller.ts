import { useCallback, useEffect, useRef, useState } from "preact/hooks";
import type { ConnectOutcome } from "../../../../applications/session/session-model";
import { useToldBusy, useToldWait } from "../../shared/hooks/told-wait";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { UNCONFIRMED, describeRestore, describeTidy, describeVerify } from "./account-text";
import { SETTINGS_NOT_KEPT, describeBackupOutcome, describeBackupRestore } from "./drive/backup-text";
import { describeFolder } from "./drive/folder-text";
import type { BackupSettings } from "../../../../applications/session/backup-model";
import { KEY_NOT_REMOVED, describeAddKey } from "./prices/prices-text";
import { type Message, describeConnect } from "./connect-text";
import type { AccountViewProps } from "./account-types";
import { saveText } from "../../presentation/save-text";
import { type SentSave, useSaveCheck } from "../../presentation/use-save-check";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import { glideTo } from "../../shared/hooks/glide-to";

type ActionKind =
  | "connect"
  | "sync"
  | "restore"
  | "restore-history"
  | "verify"
  | "tidy"
  | "folder"
  | "backup-settings"
  | "back-up"
  | "restore-backup"
  | "price-key"
  | "prices";

/** What one action answered, about the spreadsheet it was asked of: beside another one it is not shown. */
function useAnswerAbout(
  workbookId: string | undefined,
): readonly [message: Message | null, say: (message: Message | null) => void] {
  const [kept, keep] = useState<{ readonly message: Message | null; readonly about: string | undefined }>({
    message: null,
    about: undefined,
  });
  return [
    kept.about === workbookId ? kept.message : null,
    (message) => {
      keep({ message, about: workbookId });
    },
  ];
}

/** The state and actions of the account screen. The sections only draw what this returns. */
export function useAccountController(props: AccountViewProps) {
  const { state, actions } = props;
  const { busy: running, run: runOnce } = usePendingAction();
  // Which action runs, or ran last, so that its own button can say so.
  const [started, setStarted] = useState<ActionKind>("connect");
  const [uncertainRecovery, setUncertainRecovery] = useState<SentSave | null>(null);
  // A change found waiting on this device belongs to the workbook of the state it came with: its receipt is kept there.
  const waiting = state.pendingRevision ?? null;
  const pendingChange =
    (uncertainRecovery?.workbookId === state.workbook?.id ? uncertainRecovery : null) ??
    (waiting === null ? null : { commandId: waiting, workbookId: state.workbook?.id });
  const { checking, check } = useSaveCheck({
    save: props.revisionSave,
    workbookId: state.workbook?.id,
    sent: pendingChange,
  });
  const pending = running ? started : checking ? "restore-history" : null;
  const busy = pending !== null || pendingChange !== null;
  const { told: awaited, wait } = useToldWait();
  /** What is said to be going on, once it has lasted long enough to say so. */
  const lastPending = useRef(pending);
  if (pending !== null) lastPending.current = pending;
  const working = useToldBusy(pending !== null) ? lastPending.current : null;
  const connectionHeading = useRef<HTMLHeadingElement>(null);
  const answerPart = useRef<HTMLDivElement>(null);
  /** Takes the person to where an action answers, for one that ends or hides the part it was pressed in. */
  const showAnswer = useCallback((): void => {
    if (answerPart.current !== null) glideTo(answerPart.current);
    connectionHeading.current?.focus({ preventScroll: true });
  }, []);
  const ownAnswer = useState<Message | null>(null);
  const [message, setMessage] = props.answer ?? ownAnswer;
  useEffect(() => {
    if (awaited) setMessage(null);
  }, [awaited, setMessage]);
  const [checkMessage, setCheckMessage] = useAnswerAbout(state.workbook?.id);
  const [tidyMessage, setTidyMessage] = useAnswerAbout(state.workbook?.id);
  const [backupMessage, setBackupMessage] = useAnswerAbout(state.workbook?.id);
  const [priceMessage, setPriceMessage] = useAnswerAbout(state.workbook?.id);
  const [historyRestoreMessage, setHistoryRestoreMessage] = useAnswerAbout(state.workbook?.id);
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
      try {
        // The last answer stays until the next one, or until it is said that this one is awaited.
        const outcome = await wait(action());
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
      } catch {
        setMessage(UNCONFIRMED);
      }
      showAnswer();
    });
  }

  async function restoreHistory(): Promise<void> {
    const save = props.revisionSave;
    const recoverRevision = save?.recoverRevision?.bind(save);
    const { workbook, recoveryTarget } = state;
    if (busy || workbook === null || recoveryTarget == null || save === undefined || recoverRevision === undefined)
      return;
    await start("restore-history", async () => {
      const id = save.newCommandId();
      setHistoryRestoreMessage(null);
      try {
        const result = await recoverRevision(recoveryTarget, id, state.ledger.revision, workbook.id);
        if (result.status === "recorded") {
          setHistoryRestoreMessage({
            good: true,
            title: saveText.previousHistory.title[result.status],
            body: saveText.previousHistory.text(result),
          });
        } else if (isUncertainSave(result)) {
          setUncertainRecovery({ commandId: id, workbookId: workbook.id });
          setHistoryRestoreMessage({
            good: false,
            uncertain: true,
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
        setUncertainRecovery({ commandId: id, workbookId: workbook.id });
        setHistoryRestoreMessage({
          good: false,
          uncertain: true,
          title: saveText.previousHistory.title.unknown,
          body: saveText.previousHistory.lost,
        });
      }
    });
  }

  function checkHistoryRestore(): void {
    if (pendingChange === null || pending !== null) return;
    void check(saveText.previousHistory.notChecked, (result) => {
      if (result.status === "recorded" || result.status === "not-recorded") setUncertainRecovery(null);
      setHistoryRestoreMessage({
        good: result.status === "recorded",
        uncertain: isUncertainSave(result),
        title: saveText.previousHistory.checkedTitle[result.status],
        body: saveText.previousHistory.checked(result),
      });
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

  async function tidy(removeBankTabs: boolean): Promise<void> {
    if (busy) return;
    await start("tidy", async () => {
      setTidyMessage(null);
      try {
        setTidyMessage(describeTidy(await actions.tidy({ removeBankTabs })));
      } catch {
        setTidyMessage(UNCONFIRMED);
      }
    });
  }

  async function placeInFolder(chosen: string): Promise<void> {
    if (busy) return;
    await start("folder", async () => {
      setTidyMessage(null);
      try {
        setTidyMessage(describeFolder(await actions.placeInFolder(chosen)));
      } catch {
        setTidyMessage(describeFolder({ status: "unknown" }));
      }
    });
  }

  async function chooseBackups(settings: BackupSettings): Promise<void> {
    if (busy) return;
    await start("backup-settings", async () => {
      setBackupMessage(null);
      const kept = await actions.chooseBackups(settings).catch(() => false);
      if (!kept) setBackupMessage(SETTINGS_NOT_KEPT);
    });
  }

  async function backUp(): Promise<void> {
    if (busy) return;
    await start("back-up", async () => {
      setBackupMessage(null);
      try {
        const outcome = await actions.backUp();
        // What went wrong is already said by the notice the button is in.
        if (outcome.status !== "failed") setBackupMessage(describeBackupOutcome(outcome));
      } catch {
        setBackupMessage(UNCONFIRMED);
      }
    });
  }

  async function restoreBackup(id: string): Promise<void> {
    if (busy) return;
    await start("restore-backup", async () => {
      setMessage(null);
      try {
        setMessage(describeBackupRestore(await actions.restoreBackup(id)));
      } catch {
        setMessage(describeBackupRestore({ status: "unknown" }));
      }
      showAnswer();
    });
  }

  async function addPriceKey(key: string): Promise<void> {
    if (busy) return;
    await start("price-key", async () => {
      setPriceMessage(null);
      try {
        setPriceMessage(describeAddKey(await actions.addPriceKey(key)));
      } catch {
        setPriceMessage(UNCONFIRMED);
      }
    });
  }

  async function lookForPrices(): Promise<void> {
    if (busy) return;
    await start("prices", async () => {
      setPriceMessage(null);
      await actions.checkPrices().catch(() => undefined);
    });
  }

  /** The question that asks for it shows that it runs. */
  async function removePriceKey(): Promise<void> {
    setPriceMessage(null);
    const removed = await actions.removePriceKey().catch(() => false);
    if (!removed) setPriceMessage(KEY_NOT_REMOVED);
  }

  const signedOut = state.mode === "signed-out";
  const statements = state.ledger.snapshots.length;
  const canRestore =
    (state.sheet === "missing" || state.sheet === "emptied") && (statements > 0 || (props.expenseCommands ?? 0) > 0);
  return {
    state,
    actions,
    pending,
    working,
    pendingChange,
    busy,
    connectionHeading,
    answerPart,
    showAnswer,
    message,
    setMessage,
    checkMessage,
    tidyMessage,
    placeInFolder,
    backupMessage,
    chooseBackups,
    backUp,
    restoreBackup,
    priceMessage,
    addPriceKey,
    lookForPrices,
    removePriceKey,
    historyRestoreMessage,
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
