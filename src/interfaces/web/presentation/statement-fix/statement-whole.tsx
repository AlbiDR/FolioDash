import type { JSX } from "preact";
import type { LedgerState, Snapshot } from "../../../../core/portfolio/ledger";
import { changeStatement } from "../../../../core/statements/statement-change";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import { Button } from "../../shared/controls/actions/button";
import { ConfirmAction } from "../../shared/controls/confirm-action";
import { usePanelClose } from "../../shared/controls/dialog/panel-close";
import { FilePicker } from "../../shared/controls/file-picker";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { ShowWhen } from "../../shared/ui/show-when";
import { countOf } from "../count-text";
import { ChangeOutlook } from "./change-outlook";
import type { Corrections } from "./corrections";
import type { useFixing } from "./use-fixing";

/**
 * What is done to a whole statement, in the panel that edits it: a new bank file in its place, or deleting it. Deleting
 * asks first, and a chosen file changes nothing until it has been checked and saved.
 */
export function StatementWhole(props: {
  readonly corrections: Corrections;
  readonly date: IsoDate;
  /** Given on a fund's page, where it must be said that the whole statement is meant. */
  readonly isin: string | undefined;
  readonly fix: ReturnType<typeof useFixing>;
}): JSX.Element | null {
  const { corrections, date, fix } = props;
  const close = usePanelClose();
  const focusAfterRender = useFocusAfterRender();
  const { ledger } = corrections;
  const snapshot = ledger.snapshots.find((each) => each.date === date);
  if (snapshot === undefined) return null;
  // "All funds" is said on a fund's page, and only of a statement that holds more than the one being looked at.
  const many = props.isin !== undefined && Object.keys(snapshot.holdings).length > 1;
  const files = fix.step.name === "file" ? fix.step.files : null;
  const asking = fix.step.name === "ask";
  const busy = fix.saving || fix.locked;
  const changed = asking ? changeStatement(ledger, date, null, "preview") : undefined;
  return (
    <div class="statement-whole">
      <ShowWhen value={files === null}>
        <ConfirmAction
          asking={asking}
          onAsk={(open) => {
            fix.show({ name: open ? "ask" : "fields" });
          }}
          label="Delete statement"
          question={many ? "Delete it for all funds?" : `Delete ${formatDateLong(date)}?`}
          confirmLabel={many ? "Yes, for all funds" : "Yes, delete it"}
          busyLabel="Deleting…"
          keepLabel="Keep it"
          disabled={busy}
          confirmDisabled={changed?.ok === false}
          look="panel"
          onConfirm={fix.remove}
          beside={
            <FilePicker
              id="fix-new-file"
              kind="excel"
              look="button"
              level="secondary"
              label="Use a new file"
              disabled={busy}
              onChoose={(chosen) => {
                fix.show({ name: "file", files: chosen });
                focusAfterRender("fix-check-file");
              }}
            />
          }
        >
          {asking && <Consequences ledger={ledger} snapshot={snapshot} many={many} changed={changed} />}
        </ConfirmAction>
      </ShowWhen>
      <ShowWhen value={files}>
        {([file]) => (
          <div class="statement-whole-file">
            <p>
              <strong>{file.name}</strong> takes the place of the whole statement{many ? ", for all funds" : ""}.
              Nothing changes until you have checked it and saved.
            </p>
            <div class="statement-whole-answers">
              <Button
                id="fix-check-file"
                level="primary"
                disabled={busy}
                onClick={() => {
                  close(() => {
                    corrections.onNewFile(date, [file]);
                  });
                }}
              >
                Check it
              </Button>
              <Button
                onClick={() => {
                  fix.show({ name: "fields" });
                  focusAfterRender("fix-new-file");
                }}
              >
                Back
              </Button>
            </div>
          </div>
        )}
      </ShowWhen>
    </div>
  );
}

/** What deleting does, said before it is done: what goes, what is recalculated, and that it can be put back. */
function Consequences(props: {
  readonly ledger: LedgerState;
  readonly snapshot: Snapshot;
  readonly many: boolean;
  readonly changed: ReturnType<typeof changeStatement> | undefined;
}): JSX.Element {
  const { ledger, snapshot, changed } = props;
  const later = ledger.snapshots.length - 1 - ledger.snapshots.indexOf(snapshot);
  const funds = countOf(Object.keys(snapshot.holdings).length, "fund");
  if (changed?.ok === false) return <>{changed.message}</>;
  return (
    <>
      {props.many
        ? `The statement of ${formatDateLong(snapshot.date)} is deleted for all ${funds}, not only this one.`
        : `The whole statement goes, with its ${funds}.`}{" "}
      {later > 0
        ? `${countOf(later, "later statement is", "later statements are")} recalculated, and money recorded in this one is counted in the next.`
        : ledger.snapshots.length === 1
          ? "Your portfolio will be empty until you add another statement."
          : "Your figures go back to the statement before it."}{" "}
      You can put it back until your next change.
      {later > 0 && changed !== undefined && <ChangeOutlook current={ledger} changed={changed} />}
    </>
  );
}
