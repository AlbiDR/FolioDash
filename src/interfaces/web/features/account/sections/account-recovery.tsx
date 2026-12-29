import type { JSX } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { countOf } from "../../../presentation/count-text";
import { saveText } from "../../../presentation/save-text";
import { Card } from "../../../shared/controls/cards/card";
import { ConsentAction } from "../../../shared/controls/consent-action";
import { PendingButton } from "../../../shared/controls/pending-button";
import { glideTo } from "../../../shared/hooks/glide-to";
import { ShowWhen } from "../../../shared/ui/show-when";
import type { AccountShared } from "../use-account-controller";
import { Result } from "./account-result";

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
              label="Restore previous history"
              question="Replace the current portfolio history?"
              confirmLabel="Yes, replace it"
              keepLabel="Keep the current one"
              busyLabel="Restoring…"
              disabled={busy}
              blocked={state.sheet !== "ok"}
              onConfirm={restoreHistory}
            >
              Changes made since then will no longer appear.
            </ConsentAction>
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

/** Opened from the answer to "Is my data safe?". `asked` counts how often: each time the page goes to it. */
export function AccountRestore(p: { readonly shared: AccountShared; readonly asked: number }): JSX.Element {
  return (
    <ShowWhen value={p.shared.x.canRestore && p.asked > 0}>
      <RestoreCard {...p} />
    </ShowWhen>
  );
}

function RestoreCard(p: { readonly shared: AccountShared; readonly asked: number }): JSX.Element {
  const { props, x } = p.shared;
  const { state, busy, restore, statements } = x;
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const heading = title.current;
    if (heading === null || p.asked === 0) return;
    glideTo(heading.parentElement ?? heading);
    heading.focus({ preventScroll: true });
  }, [p.asked]);
  const subtitle = (
    <>
      {state.sheet === "missing" ? "Your sheet cannot be opened." : "Your sheet is empty."} This device still has{" "}
      {countOf(statements, "statement")}.
    </>
  );
  return (
    <Card title="Restore your Google Sheet" titleRef={title} subtitle={subtitle}>
      <p>
        Restoring writes the copy on this device{" "}
        {state.sheet === "missing" ? "into a new Google Sheet" : "back into your empty Google Sheet"}, then reads it
        back and checks it. The portfolio copy holds figures but not original bank statements, so those statements need
        to be imported again.{" "}
        {props.expenseCommands
          ? "The saved expense correction history on this device is also recovered into a replacement workbook; existing expense records are preserved."
          : "This device has no saved expense correction history to restore. Downloaded expense backups are restored separately, under Work expenses backup."}{" "}
        Checkpoints are not restored into a replacement workbook: this device keeps them, read only, on the{" "}
        <a href="#checkpoints">Checkpoints screen</a>.
      </p>
      <ConsentAction
        subject={[state.workbook?.id, state.sheet, state.ledger.revision, props.expenseCommands].join(" ")}
        level="primary"
        label="Restore from this device"
        question="Restore your Google Sheet from this device?"
        confirmLabel="Yes, restore it"
        keepLabel="Not now"
        busyLabel="Restoring and checking…"
        disabled={busy}
        onConfirm={restore}
      >
        {countOf(statements, "statement is", "statements are")} written into{" "}
        {state.sheet === "missing" ? "a new Google Sheet" : "your empty Google Sheet"}.
      </ConsentAction>
    </Card>
  );
}
