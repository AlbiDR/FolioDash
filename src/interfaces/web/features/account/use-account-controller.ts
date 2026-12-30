import { useCallback, useRef, useState } from "preact/hooks";
import type { ConnectOutcome } from "../../../../applications/session/session-model";
import { announce } from "../../shared/hooks/announce";
import { toldWait } from "../../shared/hooks/told-wait";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { UNCONFIRMED, describeRestore, describeTidy, describeVerify } from "./account-text";
import { SETTINGS_NOT_KEPT, describeBackupOutcome, describeBackupRestore } from "./drive/backup-text";
import { describeFolder } from "./drive/folder-text";
import { describeUseSheet } from "./drive/sheets-text";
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
  | "use-sheet"
  | "price-key"
  | "prices";

/** An answer on screen, and how to put another in its place. */
type Answer = readonly [message: Message | null, say: (message: Message | null) => void];

/** What one action answered, about the spreadsheet it was asked of: beside another one it is not shown. */
function useAnswerAbout(workbookId: string | undefined): Answer {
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
  const [told, setTold] = useState(false);
  /** Waits for `work`, and says so once that takes long enough to read (UXC-18). */
  const tellWait = <Result>(work: Promise<Result>, clear?: () => void): Promise<Result> =>
    toldWait(work, () => {
      setTold(true);
      clear?.();
    });
  const sentTo = props.revisionSave;
  const { checking, check } = useSaveCheck({
    save: sentTo && { check: (id, workbook) => tellWait(sentTo.check(id, workbook)) },
    workbookId: state.workbook?.id,
    sent: pendingChange,
  });
  const pending = running ? started : checking ? "restore-history" : null;
  const busy = pending !== null || pendingChange !== null;
  // The words of a wait go in the same step as its answer comes, so the two are never shown together.
  const working = told ? pending : null;
  const connectionHeading = useRef<HTMLHeadingElement>(null);
  const answerPart = useRef<HTMLDivElement>(null);
  /** Takes the person to where an action answers, for one that ends or hides the part it was pressed in. */
  const showAnswer = useCallback((): void => {
    if (answerPart.current !== null) glideTo(answerPart.current);
    connectionHeading.current?.focus({ preventScroll: true });
  }, []);
  const ownAnswer = useState<Message | null>(null);
  const [message, setMessage] = props.answer ?? ownAnswer;
  const [checkMessage, setCheckMessage] = useAnswerAbout(state.workbook?.id);
  const [tidyMessage, setTidyMessage] = useAnswerAbout(state.workbook?.id);
  const [backupMessage, setBackupMessage] = useAnswerAbout(state.workbook?.id);
  const [priceMessage, setPriceMessage] = useAnswerAbout(state.workbook?.id);
  const [historyRestoreMessage, setHistoryRestoreMessage] = useAnswerAbout(state.workbook?.id);
  const [clientText, setClientText] = useState("");
  const [clientError, setClientError] = useState(false);

  /**
   * Shows what an action comes to. The last answer stays until the next one takes its place, or until the wait for it is long
   * enough to be announced (UXC-18). The same answer once more changes nothing on screen, so it is spoken again.
   */
  async function answer<Outcome>(
    [shown, say]: Answer,
    act: () => Promise<Outcome>,
    describe: (outcome: Outcome) => Message | null,
    lost: Message | null = UNCONFIRMED,
  ): Promise<void> {
    let stays = shown;
    let next: Message | null;
    try {
      const outcome = await tellWait(act(), () => {
        stays = null;
        say(null);
      });
      next = describe(outcome);
    } catch {
      next = lost;
    }
    setTold(false);
    say(next);
    if (next !== null && next.title === stays?.title && next.body === stays.body)
      announce(`${next.title}. ${next.body}`, next.good ? "polite" : "urgent");
  }

  async function start(kind: ActionKind, action: () => Promise<void>): Promise<void> {
    await runOnce(() => {
      setStarted(kind);
      setTold(false);
      return action();
    });
  }

  async function run(action: () => Promise<ConnectOutcome>, kind: "connect" | "sync"): Promise<void> {
    if (busy) return;
    await start(kind, () =>
      answer([message, setMessage], action, (outcome) =>
        outcome.status === "superseded" ? null : describeConnect(outcome),
      ),
    );
  }

  async function restore(): Promise<void> {
    if (busy) return;
    await start("restore", async () => {
      await answer(
        [message, setMessage],
        () => actions.restore(),
        (outcome) => {
          const described = describeRestore(outcome);
          // A restore never carries checkpoints over, and it should not seem to: say where they stayed.
          return outcome.status === "restored" && (props.checkpointCount ?? 0) > 0
            ? { ...described, body: `${described.body} ${saveText.deviceRestore.checkpointsStay}` }
            : described;
        },
      );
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
      try {
        const result = await tellWait(recoverRevision(recoveryTarget, id, state.ledger.revision, workbook.id), () => {
          setHistoryRestoreMessage(null);
        });
        setTold(false);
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
        setTold(false);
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
    setTold(false);
    void check(saveText.previousHistory.notChecked, (result) => {
      setTold(false);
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
    await start("verify", () => answer([checkMessage, setCheckMessage], () => actions.verify(), describeVerify));
  }

  async function tidy(removeBankTabs: boolean): Promise<void> {
    if (busy) return;
    await start("tidy", () =>
      answer([tidyMessage, setTidyMessage], () => actions.tidy({ removeBankTabs }), describeTidy),
    );
  }

  async function placeInFolder(chosen: string): Promise<void> {
    if (busy) return;
    const lost = describeFolder({ status: "unknown" });
    await start("folder", () =>
      answer([tidyMessage, setTidyMessage], () => actions.placeInFolder(chosen), describeFolder, lost),
    );
  }

  async function chooseBackups(settings: BackupSettings): Promise<void> {
    if (busy) return;
    const choose = () => actions.chooseBackups(settings);
    await start("backup-settings", () =>
      answer([backupMessage, setBackupMessage], choose, (kept) => (kept ? null : SETTINGS_NOT_KEPT), SETTINGS_NOT_KEPT),
    );
  }

  async function backUp(): Promise<void> {
    if (busy) return;
    await start("back-up", () =>
      answer(
        [backupMessage, setBackupMessage],
        () => actions.backUp(),
        (outcome) =>
          // What went wrong is already said by the notice the button is in.
          outcome.status === "failed" ? null : describeBackupOutcome(outcome),
      ),
    );
  }

  async function restoreBackup(id: string): Promise<void> {
    if (busy) return;
    const lost = describeBackupRestore({ status: "unknown" });
    await start("restore-backup", async () => {
      await answer([message, setMessage], () => actions.restoreBackup(id), describeBackupRestore, lost);
      showAnswer();
    });
  }

  async function useSheet(id: string): Promise<void> {
    if (busy) return;
    await start("use-sheet", async () => {
      await answer([message, setMessage], () => actions.useSheet(id), describeUseSheet);
      showAnswer();
    });
  }

  async function addPriceKey(key: string): Promise<void> {
    if (busy) return;
    await start("price-key", () =>
      answer([priceMessage, setPriceMessage], () => actions.addPriceKey(key), describeAddKey),
    );
  }

  async function lookForPrices(): Promise<void> {
    if (busy) return;
    // What it finds shows in the row itself.
    await start("prices", () =>
      answer(
        [priceMessage, setPriceMessage],
        () => actions.checkPrices(),
        () => null,
        null,
      ),
    );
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
    useSheet,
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
