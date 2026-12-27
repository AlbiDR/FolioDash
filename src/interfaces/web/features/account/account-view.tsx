import type { JSX } from "preact";
import { PageNav } from "../../shared/ui/page-nav";
import { AccountClientId } from "./account-client-id";
import { AccountConnectionCard } from "./account-connection-card";
import { AccountDeviceSection } from "./account-device-section";
import { AccountHealth, AccountHistoryRecovery, AccountOrganize, AccountRestore } from "./account-maintenance";
import type { AccountViewProps } from "./account-types";
import { useAccountController } from "./use-account-controller";
import { ShowWhen } from "../../shared/ui/show-when";
import { ScreenIntro } from "../../presentation/screen-intro";
import { LiveStatus } from "../../shared/controls/live-status";

/** The one place to see and control where the person's data lives. Plain words, one clear next step. */
export function AccountView(props: AccountViewProps): JSX.Element {
  const x = useAccountController(props);
  const shared = { props, x };
  const { state, pending, busy, signedOut } = x;

  return (
    <section class="account screen" aria-labelledby="account-connection-heading">
      <ScreenIntro>Manage your connection, saved history and device copy.</ScreenIntro>
      {/* What comes and goes shares a part with what follows it, and brings its own distance (forms-and-buttons.css). */}
      <div class="account-part">
        <LiveStatus as="div" class="status" busy={busy}>
          <ShowWhen value={pending}>
            {(pending) => (
              <p>
                {pending === "connect"
                  ? "Waiting for Google…"
                  : pending === "sync"
                    ? "Checking your latest saved history…"
                    : pending === "restore"
                      ? "Restoring your spreadsheet and checking the result…"
                      : pending === "restore-history"
                        ? "Restoring or checking your previous portfolio history…"
                        : pending === "verify"
                          ? "Reading and checking your saved statements…"
                          : pending === "folder"
                            ? "Moving your sheet into its folder…"
                            : "Checking and organizing your data…"}
              </p>
            )}
          </ShowWhen>
        </LiveStatus>
        <AccountConnectionCard shared={shared} />
      </div>

      {!signedOut && state.workbook !== null && (
        <PageNav
          items={[
            { id: "account-health-heading", label: "Verify" },
            { id: "account-maintenance-heading", label: "Organize" },
            { id: "account-device-heading", label: "Storage" },
          ]}
        />
      )}

      {!signedOut && state.workbook !== null && (
        <div class="account-part">
          <AccountHistoryRecovery shared={shared} />
          <div class="account-tools">
            <AccountHealth shared={shared} />
            <AccountOrganize shared={shared} />
          </div>
        </div>
      )}

      <div class="account-part">
        <AccountRestore shared={shared} />
        <AccountDeviceSection shared={shared} />
      </div>

      <AccountClientId shared={shared} />
    </section>
  );
}
