import type { JSX } from "preact";
import { Result } from "./account-result";
import type { AccountShared } from "./use-account-controller";
import { Disclosure } from "../../shared/controls/disclosure";
import { PendingButton } from "../../shared/controls/pending-button";
import { countOf } from "../../presentation/count-text";
import { saveText } from "../../presentation/save-text";

export function AccountHistoryRecovery(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const {
    state,
    pending,
    pendingChange,
    busy,
    confirmHistoryRestore,
    setConfirmHistoryRestore,
    historyRestoreMessage,
    restoreHistory,
    checkHistoryRestore,
    signedOut,
  } = x;
  return (
    <>
      {!signedOut &&
        state.workbook !== null &&
        (state.recoveryTarget != null || pendingChange !== null || historyRestoreMessage !== null) && (
          <section class="account-section" aria-labelledby="account-recover-history-heading">
            <h2 id="account-recover-history-heading" class="card-title">
              Restore the previous history
            </h2>
            <p>
              Restore the portfolio and bank statements from before the most recent earlier-history insertion. Changes
              made since then will no longer appear in the current portfolio. Work expenses are not changed.
            </p>
            {state.recoveryTarget != null && pendingChange === null && (
              <>
                <label class="check">
                  <input
                    type="checkbox"
                    checked={confirmHistoryRestore}
                    disabled={busy}
                    onChange={(event) => {
                      setConfirmHistoryRestore(event.currentTarget.checked);
                    }}
                  />{" "}
                  I understand that this replaces the current portfolio history.
                </label>
                <PendingButton
                  busy={pending === "restore-history"}
                  label="Restore previous history"
                  busyLabel="Restoring…"
                  disabled={busy || !confirmHistoryRestore || state.sheet !== "ok"}
                  onClick={() => {
                    void restoreHistory();
                  }}
                />
              </>
            )}
            {pendingChange !== null && (
              <>
                <p>{saveText.unresolved.historyInAccount}</p>
                <PendingButton
                  busy={pending === "restore-history"}
                  label="Check what happened"
                  busyLabel="Checking…"
                  disabled={pending !== null}
                  onClick={() => {
                    void checkHistoryRestore();
                  }}
                />
              </>
            )}
            <Result message={historyRestoreMessage} />
          </section>
        )}
    </>
  );
}

export function AccountHealth(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const { state, pending, busy, checkMessage, verify, signedOut } = x;
  return (
    <>
      {!signedOut && state.workbook !== null && (
        <section class="account-section account-health" aria-labelledby="account-health-heading">
          <h2 id="account-health-heading" class="card-title" tabIndex={-1}>
            Verify your history
          </h2>
          <p class="card-subtitle">
            Check saved records and compare attached bank statements with your figures. Manual entries have no statement
            to compare. Your data stays unchanged.
          </p>
          <PendingButton
            busy={pending === "verify"}
            label="Check my history"
            busyLabel="Checking your history…"
            disabled={busy}
            onClick={() => void verify()}
          />
          <Result message={checkMessage} />
        </section>
      )}
    </>
  );
}

export function AccountOrganize(p: { readonly shared: AccountShared }): JSX.Element {
  const { x } = p.shared;
  const { state, pending, busy, tidyMessage, tidy, signedOut } = x;
  return (
    <>
      {!signedOut && state.workbook !== null && (
        <section class="account-section account-maintenance" aria-labelledby="account-maintenance-heading">
          <h2 id="account-maintenance-heading" class="card-title" tabIndex={-1}>
            Organize your spreadsheet
          </h2>
          <p class="card-subtitle">Your spreadsheet is maintained automatically. Rebuild its views here when needed.</p>
          {state.organization !== undefined && (
            <p role="status" class="hint">
              {state.organization.message}
            </p>
          )}
          <Disclosure summary="What organizing changes">
            <p class="hint">
              Tabs are ordered: portfolio, work expenses, newest bank statement first, then your other tabs and hidden
              records. Matching duplicate bank tabs are consolidated from retained statements. Unrecognised or edited
              tabs are preserved for review. Financial records and exact imported sources are kept.
            </p>
          </Disclosure>
          <PendingButton
            busy={pending === "tidy"}
            label="Organize spreadsheet"
            busyLabel="Organizing your spreadsheet…"
            disabled={busy}
            onClick={() => void tidy()}
          />
          <Result message={tidyMessage} />
        </section>
      )}
    </>
  );
}

export function AccountRestore(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const { state, pending, busy, confirmRestore, setConfirmRestore, restore, statements, canRestore } = x;
  return (
    <>
      {canRestore && (
        <div class="card">
          <h3 class="card-title">Restore your Google Sheet</h3>
          <p class="card-subtitle">
            {state.sheet === "missing" ? "Your sheet cannot be opened." : "Your sheet is empty."} This device still has{" "}
            {countOf(statements, "statement")}.
          </p>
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
          <label class="check">
            <input
              type="checkbox"
              disabled={busy}
              checked={confirmRestore}
              onChange={(event) => {
                setConfirmRestore(event.currentTarget.checked);
              }}
            />{" "}
            Yes, restore my Google Sheet from this device
          </label>
          <PendingButton
            class="primary"
            busy={pending === "restore"}
            label="Restore from this device"
            busyLabel="Restoring and checking…"
            disabled={busy || !confirmRestore}
            onClick={() => void restore()}
          />
        </div>
      )}
    </>
  );
}
