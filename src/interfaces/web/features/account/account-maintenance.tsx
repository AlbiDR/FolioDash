import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { describeTabCount } from "./account-text";
import { Result } from "./account-result";
import type { AccountShared } from "./use-account-controller";
import { describeFolderChoice, describeFolderPlan } from "./folder-text";
import { Button } from "../../shared/controls/actions/button";
import { Notice } from "../../shared/controls/notice";
import { ConsentAction } from "../../shared/controls/consent-action";
import { Disclosure } from "../../shared/controls/disclosure";
import { PendingButton } from "../../shared/controls/pending-button";
import { countOf } from "../../presentation/count-text";
import { saveText } from "../../presentation/save-text";
import { LiveStatus } from "../../shared/controls/live-status";
import { Card } from "../../shared/controls/cards/card";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { ChangeCue } from "../../shared/ui/change-cue";
import { ShowWhen } from "../../shared/ui/show-when";

export function AccountHistoryRecovery(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const { state, pending, pendingChange, busy, historyRestoreMessage, restoreHistory, checkHistoryRestore, signedOut } =
    x;
  return (
    <ShowWhen
      value={
        !signedOut &&
        (state.recoveryTarget != null || pendingChange !== null || historyRestoreMessage !== null) &&
        state.workbook
      }
    >
      {(workbook) => (
        <Card as="section" title="Restore the previous history" titleId="account-recover-history-heading">
          <p>
            Restore the portfolio and bank statements from before the most recent earlier-history insertion. Changes
            made since then will no longer appear in the current portfolio. Work expenses are not changed.
          </p>
          {state.recoveryTarget != null && pendingChange === null && (
            <ConsentAction
              subject={[workbook.id, state.recoveryTarget, state.ledger.revision].join(" ")}
              sentence="I understand that this replaces the current portfolio history."
              label="Restore previous history"
              busyLabel="Restoring…"
              disabled={busy}
              blocked={state.sheet !== "ok"}
              onConfirm={restoreHistory}
            />
          )}
          {pendingChange !== null && (
            <>
              <p>{saveText.unresolved.historyInAccount}</p>
              <PendingButton
                busy={pending === "restore-history"}
                label="Check what happened"
                busyLabel="Checking…"
                disabled={pending !== null}
                onClick={checkHistoryRestore}
              />
            </>
          )}
          <Result message={historyRestoreMessage} />
        </Card>
      )}
    </ShowWhen>
  );
}

export function AccountHealth(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const { state, pending, busy, checkMessage, verify, signedOut } = x;
  return (
    <>
      {!signedOut && state.workbook !== null && (
        <Card
          as="section"
          class="account-health"
          title="Verify your history"
          titleId="account-health-heading"
          focusable
          subtitle="Check saved records and compare attached bank statements with your figures. Manual entries have no statement to compare. Your data stays unchanged."
        >
          <PendingButton
            busy={pending === "verify"}
            label="Check my history"
            busyLabel="Checking your history…"
            disabled={busy}
            onClick={() => void verify()}
          />
          <Result message={checkMessage} />
        </Card>
      )}
    </>
  );
}

export function AccountOrganize(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const { state, actions, pending, busy, tidyMessage, tidy, placeInFolder, signedOut } = x;
  const checked = !signedOut && state.sheet === "ok" ? state.syncedAt : null;
  // Looked at when this screen opens and after each check of the sheet, never on another screen.
  useEffect(() => {
    if (checked !== null) void actions.checkFolder();
  }, [checked, state.workbook?.id]);
  const several = state.sheet === "ok" && state.folder?.status === "several" ? state.folder.folders : null;
  const words = state.organization?.message ?? "";
  const line = useRef<HTMLElement>(null);
  useHeightGlide(line, words, Infinity, ["--time-notice", "--ease-morph"]);
  return (
    <>
      {!signedOut && state.workbook !== null && (
        <Card
          as="section"
          class="account-maintenance"
          title="Organize your data"
          titleId="account-maintenance-heading"
          focusable
          subtitle="Your spreadsheet is maintained automatically. Rebuild its views here when needed."
        >
          {state.organization !== undefined && (
            <LiveStatus class="hint" elementRef={line}>
              <ChangeCue value={words}>{words}</ChangeCue>
            </LiveStatus>
          )}
          {state.workbookTabs !== undefined && <p class="hint">{describeTabCount(state.workbookTabs)}</p>}
          <Disclosure summary="What organizing changes">
            <p class="hint">
              Tabs are ordered: portfolio, work expenses, newest bank statement first, then your other tabs and hidden
              records. Matching duplicate bank tabs are consolidated from retained statements. Unrecognized or edited
              tabs are preserved for review. Financial records and exact imported sources are kept.
            </p>
          </Disclosure>
          <ShowWhen value={state.sheet === "ok" ? describeFolderPlan(state.folder) : null}>
            {(plan) => <p class="hint">{plan}</p>}
          </ShowWhen>
          <ShowWhen value={several}>
            {(folders) => (
              <Notice
                tone="unknown"
                role="status"
                title={`${folders.length === 2 ? "Two" : "Several"} FolioDash folders were found`}
                action={folders.map((folder) => (
                  <Button key={folder.id} disabled={busy} onClick={() => void placeInFolder(folder.id)}>
                    {describeFolderChoice(folder.createdTime)}
                  </Button>
                ))}
              >
                <p>FolioDash will not guess which one is yours. Choose where your sheet should go.</p>
              </Notice>
            )}
          </ShowWhen>
          <PendingButton
            busy={pending === "tidy"}
            label="Organize your data"
            busyLabel="Organizing your data…"
            disabled={busy}
            onClick={() => void tidy()}
          />
          <Result message={tidyMessage} />
        </Card>
      )}
    </>
  );
}

export function AccountRestore(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const { state, busy, restore, statements, canRestore } = x;
  const subtitle = (
    <>
      {state.sheet === "missing" ? "Your sheet cannot be opened." : "Your sheet is empty."} This device still has{" "}
      {countOf(statements, "statement")}.
    </>
  );
  return (
    <ShowWhen value={canRestore}>
      {() => (
        <Card title="Restore your Google Sheet" level={3} subtitle={subtitle}>
          <p>
            Restoring writes the copy on this device{" "}
            {state.sheet === "missing" ? "into a new Google Sheet" : "back into your empty Google Sheet"}, then reads it
            back and checks it. The portfolio copy holds figures but not original bank statements, so those statements
            need to be imported again.{" "}
            {props.expenseCommands
              ? "The saved expense correction history on this device is also recovered into a replacement workbook; existing expense records are preserved."
              : "This device has no saved expense correction history to restore. Downloaded expense backups are restored separately below."}{" "}
            Checkpoints are not restored into a replacement workbook: this device keeps them, read only, on the{" "}
            <a href="#checkpoints">Checkpoints screen</a>.
          </p>
          <ConsentAction
            subject={[state.workbook?.id, state.sheet, state.ledger.revision, props.expenseCommands].join(" ")}
            sentence="Yes, restore my Google Sheet from this device"
            level="primary"
            label="Restore from this device"
            busyLabel="Restoring and checking…"
            disabled={busy}
            onConfirm={restore}
          />
        </Card>
      )}
    </ShowWhen>
  );
}
