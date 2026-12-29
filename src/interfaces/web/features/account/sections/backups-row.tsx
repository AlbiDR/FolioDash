import type { JSX } from "preact";
import { useEffect, useState } from "preact/hooks";
import { BACKUP_KEEPS, type BackupSettings } from "../../../../../applications/session/backup-model";
import { ConsentAction } from "../../../shared/controls/consent-action";
import { Notice } from "../../../shared/controls/notice";
import { PendingButton } from "../../../shared/controls/pending-button";
import { ToolRow } from "../../../shared/controls/rows/tool-row";
import { SelectField } from "../../../shared/controls/select-field";
import { StatusTag } from "../../../shared/controls/status-tag";
import { ShowWhen } from "../../../shared/ui/show-when";
import {
  describeBackup,
  describeBackupProblem,
  describeBackups,
  describeReplacing,
  describeTaking,
} from "../drive/backup-text";
import type { AccountShared } from "../use-account-controller";
import { Result } from "./account-result";

const EVERY = { week: "Every week", month: "Every month", off: "Only before a big change" } as const;

/** Which backups there are, how they are made, and the way back to one. */
export function BackupsRow(p: { readonly shared: AccountShared }): JSX.Element {
  const { state, actions, pending, busy, backupMessage, chooseBackups, backUp, restoreBackup } = p.shared.x;
  const [chosen, setChosen] = useState("");
  const [asked, setAsked] = useState<BackupSettings | null>(null);
  // Looked at when this screen opens and after each look at the sheet, also when the sheet itself cannot be used.
  useEffect(() => {
    void actions.checkBackups();
  }, [state.syncedAt, state.sheet, state.connection, state.workbook?.id]);
  const place = state.backups?.status === "kept" ? state.backups : null;
  const backup = place?.backups.find((entry) => entry.id === chosen) ?? null;
  const settings = asked ?? place?.settings;
  const choose = (change: Partial<BackupSettings>): void => {
    if (settings === undefined) return;
    const next = { ...settings, ...change };
    setAsked(next);
    void chooseBackups(next).finally(() => {
      setAsked(null);
    });
  };
  return (
    <ToolRow
      class="account-backups"
      name="Backups"
      description="Go back to an earlier copy of your sheet"
      status={place?.problem !== undefined && <StatusTag tone="review">To do</StatusTag>}
    >
      <p>{describeBackups(state.backups)}</p>
      <ShowWhen value={place?.problem}>
        {(problem) => (
          <Notice
            tone="warning"
            title="The newest backup is missing"
            action={
              <PendingButton
                busy={pending === "back-up"}
                label="Back up now"
                busyLabel="Backing up…"
                disabled={busy}
                onClick={() => void backUp()}
              />
            }
          >
            <p>{describeBackupProblem(problem)}</p>
          </Notice>
        )}
      </ShowWhen>
      {place !== null && place.backups.length > 0 && (
        <SelectField label="Go back to" value={backup?.id ?? ""} disabled={busy} onChange={setChosen}>
          <option value="">Choose a backup</option>
          {place.backups.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {describeBackup(entry, place.backups)}
            </option>
          ))}
        </SelectField>
      )}
      <ShowWhen value={backup}>
        {({ id, made }) => (
          <div class="backup-restore">
            <p>{describeReplacing(state)}</p>
            <ConsentAction
              subject={[id, state.workbook?.id, state.sheet, state.ledger.revision].join(" ")}
              level="primary"
              label="Restore this backup"
              question={
                state.sheet === "missing" ? "Make this backup your sheet?" : "Replace your sheet with this backup?"
              }
              confirmLabel={state.sheet === "missing" ? "Yes, restore it" : "Yes, replace it"}
              keepLabel={state.sheet === "missing" ? "Not now" : "Keep my sheet"}
              busyLabel="Restoring and checking…"
              disabled={busy}
              onConfirm={async () => {
                await restoreBackup(id);
                setChosen("");
              }}
            >
              {describeTaking(made, state)}
            </ConsentAction>
          </div>
        )}
      </ShowWhen>
      {settings !== undefined && (
        <div class="backup-settings">
          <SelectField
            label="Make one"
            value={settings.every}
            disabled={busy}
            hint="One is always made before you replace or delete a statement."
            onChange={(value) => {
              const every = (["week", "month", "off"] as const).find((choice) => choice === value);
              if (every !== undefined) choose({ every });
            }}
          >
            {Object.entries(EVERY).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Keep"
            value={String(settings.keep)}
            disabled={busy}
            hint="Older ones go to your Google Drive trash."
            onChange={(value) => {
              const keep = BACKUP_KEEPS.find((choice) => String(choice) === value);
              if (keep !== undefined) choose({ keep });
            }}
          >
            {BACKUP_KEEPS.map((count) => (
              <option key={count} value={String(count)}>
                {`The last ${String(count)}`}
              </option>
            ))}
          </SelectField>
        </div>
      )}
      <Result message={backupMessage} />
    </ToolRow>
  );
}
