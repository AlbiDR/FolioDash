import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { Card } from "../../../shared/controls/cards/card";
import { Stratum } from "../../../shared/controls/cards/stratum";
import { PendingButton } from "../../../shared/controls/pending-button";
import { useHeightGlide } from "../../../shared/motion/height-glide";
import { ChangeCue } from "../../../shared/ui/change-cue";
import { ShowWhen } from "../../../shared/ui/show-when";
import { describeSafety } from "../safety-text";
import type { AccountShared } from "../use-account-controller";

const BUTTON = {
  connect: { label: "Continue with Google", busyLabel: "Waiting for Google…" },
  reconnect: { label: "Reconnect with Google", busyLabel: "Syncing…" },
  sync: { label: "Sync now", busyLabel: "Syncing…" },
  restore: {
    label: "See how to restore it",
    busyLabel: "See how to restore it",
  },
} as const;

/** "Is my data safe?": the answer, the one thing to do about it, and how much is saved. */
export function AccountSafeCard(p: {
  readonly shared: AccountShared;
  readonly onShowRestore: () => void;
}): JSX.Element {
  const { props, x } = p.shared;
  const { state, actions, pending, busy, connectionHeading, run, signedOut, statements, canRestore } = x;
  const { tone, answer, more, action } = describeSafety(state, props.now, canRestore);
  const line = useRef<HTMLParagraphElement>(null);
  useHeightGlide(line, more, Infinity, ["--time-notice", "--ease-morph"]);
  const press = {
    connect: () => void run(() => actions.connect(), "connect"),
    reconnect: () => void run(() => actions.reconnect(), "sync"),
    sync: () => void run(() => actions.refresh(), "sync"),
    restore: p.onShowRestore,
  };
  return (
    <Card look="deep" class="account-safe">
      <Stratum step={0} class="safety">
        <h2 id="account-connection-heading" class="safety-question" ref={connectionHeading} tabIndex={-1}>
          Is my data safe?
        </h2>
        <p class="safety-answer" data-tone={tone}>
          <ChangeCue value={answer}>{answer}</ChangeCue>
        </p>
        <p ref={line} class="safety-more">
          <ChangeCue value={more}>{more}</ChangeCue>
        </p>
        <ShowWhen value={signedOut && !props.clientConfigured}>
          <p class="hint">Add a Google client ID under Advanced to connect.</p>
        </ShowWhen>
        <PendingButton
          level="secondary"
          busy={pending === (action === "connect" ? "connect" : "sync") && action !== "restore"}
          {...BUTTON[action]}
          disabled={busy || (action === "connect" && !props.clientConfigured)}
          onClick={press[action]}
        />
      </Stratum>
      {!signedOut && (
        <>
          <Stratum step={1} as="dl" class="safety-count">
            <dt>Statements</dt>
            <dd>{statements}</dd>
          </Stratum>
          <Stratum step={2} as="dl" class="safety-count">
            <dt>Days of work expenses</dt>
            <dd>{props.expenseDays ?? 0}</dd>
          </Stratum>
        </>
      )}
    </Card>
  );
}
