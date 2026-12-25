import type { JSX } from "preact";
import { describeAge } from "./time-ago";
import { PendingButton } from "../../shared/controls/pending-button";
import { Icon } from "../../shared/ui/icons";
import { SHEET_TEXT } from "./account-text";
import { Result } from "./account-result";
import type { AccountShared } from "./use-account-controller";
import { MissingValue } from "../../presentation/missing-value";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import { StatusTag } from "../../shared/controls/status-tag";

export function AccountConnectionCard(p: { readonly shared: AccountShared }): JSX.Element {
  const { props, x } = p.shared;
  const { state, actions, pending, busy, connectionHeading, message, run, signedOut, statements } = x;
  const tone = signedOut
    ? "quiet"
    : state.connection === "reconnect" || state.connection === "offline"
      ? "review"
      : state.connection !== "renewing" && state.connection !== "waiting" && state.mode === "online"
        ? "done"
        : "quiet";
  return (
    <Card
      class="account-summary"
      title="Your connection"
      titleId="account-connection-heading"
      titleRef={connectionHeading}
    >
      {/* shared-allow card-by-hand: the connection's state, a mark and words in its tone, where a card has plain words */}
      <p class="card-subtitle">
        <StatusTag tone={tone}>
          {signedOut
            ? "Not set up yet."
            : state.connection === "renewing"
              ? "Renewing Google access with the account FolioDash remembers…"
              : state.connection === "waiting"
                ? "Showing your saved copy. Your next tap renews Google access quietly, then checks for changes."
                : state.connection === "reconnect"
                  ? "Google access could not be renewed quietly. Reconnect to check your latest history."
                  : state.connection === "offline"
                    ? "Google could not be reached. Showing your saved copy; automatic checks resume when available."
                    : state.mode === "online"
                      ? "Your last Google check completed. Changes are checked automatically while the app is open."
                      : "Showing your saved copy while FolioDash checks Google for changes."}
        </StatusTag>
      </p>
      {signedOut ? (
        <>
          <p>Connect Google to create a private spreadsheet in your Drive. You control who can share it.</p>
          {!props.clientConfigured && <p class="hint">Add a Google client ID under Advanced to connect.</p>}
          <PendingButton
            level="primary"
            busy={pending === "connect"}
            label="Continue with Google"
            busyLabel="Waiting for Google…"
            disabled={busy || !props.clientConfigured}
            onClick={() => void run(() => actions.connect(), "connect")}
          />
        </>
      ) : (
        <>
          <dl class="facts stacked">
            <div>
              <dt>Your Google Sheet</dt>
              <dd>
                {state.workbook === null ? (
                  <MissingValue spoken="None" />
                ) : (
                  <a href={state.workbook.url} target="_blank" rel="noreferrer">
                    Open in Google Sheets
                  </a>
                )}
              </dd>
            </div>
            <div>
              <dt>Statements saved</dt>
              <dd>{statements}</dd>
            </div>
            <div>
              <dt>Last checked against Google</dt>
              <dd>
                {state.syncedAt === null ? <MissingValue spoken="Not yet" /> : describeAge(props.now, state.syncedAt)}
              </dd>
            </div>
            <div>
              <dt>Sheet health</dt>
              <dd>{SHEET_TEXT[state.sheet]}</dd>
            </div>
            {state.trailingRows > 0 && (
              <div>
                <dt>Unfinished rows ignored</dt>
                <dd>{state.trailingRows}</dd>
              </div>
            )}
          </dl>
          <PendingButton
            level="primary"
            busy={pending === "sync"}
            icon={<Icon name="history" size={16} />}
            label={state.connection === "reconnect" ? "Reconnect with Google" : "Sync now"}
            busyLabel="Syncing…"
            disabled={busy}
            onClick={() =>
              void run(() => (state.connection === "reconnect" ? actions.reconnect() : actions.refresh()), "sync")
            }
          />
        </>
      )}

      <Result message={message} />
      {message !== null && !message.good && state.connection !== "reconnect" && (
        <Button
          disabled={busy || !props.clientConfigured}
          onClick={() => void run(() => actions.reconnect(), "connect")}
        >
          Reconnect with Google
        </Button>
      )}
      {!signedOut && (
        <Button
          level="quiet"
          disabled={busy || !props.clientConfigured}
          onClick={() => void run(() => actions.reconnect({ differentAccount: true }), "connect")}
        >
          Use a different Google account
        </Button>
      )}
    </Card>
  );
}
