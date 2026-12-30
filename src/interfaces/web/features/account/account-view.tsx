import type { JSX } from "preact";
import { useState } from "preact/hooks";
import { Button } from "../../shared/controls/actions/button";
import { LiveStatus } from "../../shared/controls/live-status";
import { ShowWhen } from "../../shared/ui/show-when";
import type { AccountViewProps } from "./account-types";
import { AccountClientId } from "./sections/account-client-id";
import { AccountFoot } from "./sections/account-foot";
import { AccountPlaceCard } from "./sections/account-place-card";
import { AccountHistoryRecovery, AccountRestore } from "./sections/account-recovery";
import { Result } from "./sections/account-result";
import { AccountSafeCard } from "./sections/account-safe-card";
import { AccountSheets } from "./sections/account-sheets";
import { AccountTools } from "./sections/account-tools";
import { useAccountController } from "./use-account-controller";

const WORKING = {
  connect: "Waiting for Google…",
  sync: "Checking your latest saved history…",
  restore: "Restoring your spreadsheet and checking the result…",
  "restore-history": "Restoring or checking your previous portfolio history…",
  verify: "Reading and checking your saved statements…",
  folder: "Moving your sheet into its folder…",
  "backup-settings": "Saving your choice…",
  "back-up": "Making a backup and checking it…",
  "restore-backup": "Restoring your backup and checking the result…",
  "use-sheet": "Opening the other sheet and checking it…",
  "price-key": "Trying your key…",
  prices: "Looking for new prices…",
  tidy: "Checking and organizing your data…",
} as const;

/** The one place to see and control where the person's data lives, as three questions: is it safe, where is it, and what
 * can I do. What only sometimes applies (an answer, a restore) stands between them while it does. */
export function AccountView(props: AccountViewProps): JSX.Element {
  const x = useAccountController(props);
  const shared = { props, x };
  const { state, working, busy, message, run, actions } = x;
  const [asked, setAsked] = useState(0);

  return (
    <section class="account screen" aria-labelledby="account-connection-heading">
      {/* What comes and goes shares a part with what follows it, and brings its own distance (forms-and-buttons.css). */}
      <div class="account-part" ref={x.answerPart}>
        <LiveStatus as="div" class="status" busy={working !== null}>
          <ShowWhen value={working}>{(kind) => <p>{WORKING[kind]}</p>}</ShowWhen>
        </LiveStatus>
        <Result
          message={message}
          action={
            message !== null &&
            !message.good &&
            state.connection !== "reconnect" && (
              <Button
                disabled={busy || !props.clientConfigured}
                onClick={() => void run(() => actions.reconnect(), "connect")}
              >
                Reconnect with Google
              </Button>
            )
          }
        />
        <div class="account-first">
          <AccountSafeCard
            shared={shared}
            onShowRestore={() => {
              setAsked((times) => times + 1);
            }}
          />
          <AccountPlaceCard shared={shared} />
        </div>
      </div>

      <div class="account-part">
        <AccountSheets shared={shared} />
        <AccountRestore shared={shared} asked={asked} />
        <AccountHistoryRecovery shared={shared} />
        <AccountTools shared={shared} />
      </div>

      <AccountClientId shared={shared} />
      <AccountFoot shared={shared} />
    </section>
  );
}
