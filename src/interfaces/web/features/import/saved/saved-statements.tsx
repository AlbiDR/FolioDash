import type { JSX } from "preact";
import { useState } from "preact/hooks";
import type { LedgerState } from "../../../../../core/portfolio/ledger";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import type { TakenBackStatement } from "../../../../../applications/session/session-model";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { countOf } from "../../../presentation/count-text";
import { SaveOutcome } from "../../../presentation/save-outcome";
import { saveText } from "../../../presentation/save-text";
import { ConfirmAction } from "../../../shared/controls/confirm-action";
import { LiveStatus } from "../../../shared/controls/live-status";
import { RowLink } from "../../../shared/controls/row-link";
import { useLatestChange } from "./use-latest-change";

/** How many of the newest statements the list names; the rest are one row away, on Month by month. */
const SHOWN = 6;

/** What the list needs to change the latest statement. Left out where nothing can be changed. */
export interface LatestStatementActions {
  readonly save: RemoteSave;
  readonly workbookId: string;
  readonly takenBack: TakenBackStatement | null;
  readonly disabled: boolean;
  readonly onReplace: () => void;
  readonly onRecord: (next: LedgerState) => void;
  readonly onLock?: (locked: boolean) => void;
}

/**
 * The statements already saved to the connected spreadsheet, newest first, so a person can see what is there before
 * adding another, and can replace, remove or put back the latest one. It names dates and fund counts only; every figure
 * stays on Month by month.
 */
export function SavedStatements(props: {
  readonly ledger: LedgerState;
  readonly latest?: LatestStatementActions;
}): JSX.Element | null {
  const { ledger, latest } = props;
  const { snapshots } = ledger;
  if (snapshots.length === 0 && (latest?.takenBack ?? null) === null) return null;
  const newest = snapshots.slice(-SHOWN).reverse();
  return (
    <section class="card saved-statements" aria-labelledby="saved-statements-heading">
      <h2 id="saved-statements-heading" class="card-title">
        Saved statements
      </h2>
      <p class="card-subtitle">{countOf(snapshots.length, "statement")} in your spreadsheet, newest first.</p>
      <ul class="saved-statements-list">
        {newest.map((snapshot) => (
          <li key={snapshot.date}>
            <span>{formatDateLong(snapshot.date)}</span>
            <span class="saved-statements-funds">{countOf(Object.keys(snapshot.holdings).length, "fund")}</span>
          </li>
        ))}
      </ul>
      {latest !== undefined && <LatestActions ledger={ledger} latest={latest} />}
      {snapshots.length > 0 && <RowLink href="#months">Month by month</RowLink>}
    </section>
  );
}

function LatestActions(props: { readonly ledger: LedgerState; readonly latest: LatestStatementActions }): JSX.Element {
  const { ledger, latest } = props;
  const { takenBack } = latest;
  const [asking, setAsking] = useState<"remove" | "undo" | null>(null);
  const { change, saving, locked, checking, answer, checkChange } = useLatestChange({
    ledger,
    save: latest.save,
    workbookId: latest.workbookId,
    onRecord: latest.onRecord,
    onLock: latest.onLock,
  });
  const newest = ledger.snapshots.at(-1);
  const disabled = latest.disabled || saving || locked;
  const [title, text] =
    answer === null
      ? ["", ""]
      : answer.status === "not-recorded" || answer.status === "cannot-tell"
        ? [saveText.statement.checkedTitle[answer.status], saveText.statement.checked(answer)]
        : [saveText.statement.title[answer.status], saveText.statement.text(answer)];
  return (
    <div class="saved-statements-latest">
      {newest !== undefined && (
        <div class="saved-statements-actions">
          <button type="button" disabled={disabled} onClick={latest.onReplace}>
            Replace latest
          </button>
          <ConfirmAction
            asking={asking === "remove"}
            onAsk={(asking) => {
              setAsking(asking ? "remove" : null);
            }}
            label="Remove latest"
            question={`Remove the statement of ${formatDateLong(newest.date)}?`}
            confirmLabel="Yes, remove it"
            busyLabel="Removing…"
            keepLabel="Keep it"
            disabled={disabled}
            look="panel"
            onConfirm={() => change("remove")}
          >
            <p>
              {ledger.snapshots.length === 1
                ? "Your portfolio will be empty until you add another statement."
                : "Your figures go back to the statement before it."}{" "}
              You can put it back afterwards.
            </p>
          </ConfirmAction>
        </div>
      )}
      {takenBack !== null && (
        <div class="saved-statements-taken-back">
          <p>
            The statement of {formatDateLong(takenBack.date)} was {takenBack.replaced ? "replaced" : "removed"}.
          </p>
          <ConfirmAction
            asking={asking === "undo"}
            onAsk={(asking) => {
              setAsking(asking ? "undo" : null);
            }}
            label="Put it back"
            question={`Put back the statement of ${formatDateLong(takenBack.date)}?`}
            confirmLabel="Yes, put it back"
            busyLabel="Putting it back…"
            keepLabel="Leave it"
            disabled={disabled}
            look="panel"
            onConfirm={() => change("undo")}
          >
            {takenBack.replaced && <p>It takes the place of the statement saved instead of it.</p>}
          </ConfirmAction>
        </div>
      )}
      <LiveStatus as="div" busy={saving}>
        <SaveOutcome
          level={3}
          outcome={answer === null ? null : { answer, title, words: <p>{text}</p> }}
          check={{ onCheck: checkChange, checking }}
        />
      </LiveStatus>
    </div>
  );
}
