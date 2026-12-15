import type { JSX } from "preact";
import type { HistoryStatement } from "../../../../applications/import/history-import";
import type { RemoteSave } from "../../../../applications/import/import-model";
import { formatDateLong } from "../../../../core/values/iso-date";
import { Amount } from "../../presentation/privacy/privacy";
import type { Failure, Stage } from "./excel-history-types";
import { CheckSaveButton } from "../../shared/controls/check-save-button";
import { SaveProgress } from "../../shared/controls/save-progress";
import { Presence } from "../../shared/ui/presence";
import { Notice } from "../../shared/controls/notice";

/** From the final confirmation to the end: the saves in progress, a pause with its way on, or the finished history. */
export function ExcelConfirmStage(props: {
  readonly stage: Stage;
  readonly statements: readonly HistoryStatement[];
  readonly saved: number;
  readonly save: RemoteSave | undefined;
  readonly saveRemaining: (save: RemoteSave) => Promise<void>;
  readonly failure: Failure | null;
  readonly uncertain: boolean;
  readonly checking: boolean;
  readonly check: (save: RemoteSave) => Promise<void>;
}): JSX.Element {
  const { stage, statements, saved, save, saveRemaining, failure, uncertain, checking, check } = props;
  return (
    <>
      <p>
        {statements.length} statements reviewed. {saved} saved and checked. Each statement is saved separately; if
        saving stops, earlier confirmed statements remain saved.
      </p>
      <ol>
        {statements.map((statement, index) => (
          <li key={statement.commandId}>
            {formatDateLong(statement.date)}: {statement.statement.funds.length} funds,{" "}
            <Amount cents={statement.statement.fundsSubtotal} />.{" "}
            {index < saved ? "Saved and checked." : "Not yet confirmed saved."}
          </li>
        ))}
      </ol>
      {stage === "confirm" && (
        <>
          <p>
            Confirm to save these statements, including their bank-sheet contents and your reviewed cash decisions, to
            your connected Google spreadsheet.
          </p>
          {save === undefined ? (
            <Notice tone="warning" role="static">
              <p>Connect to Google before saving. No history has been saved.</p>
            </Notice>
          ) : (
            <button
              type="button"
              class="primary"
              onClick={() => {
                void saveRemaining(save);
              }}
            >
              Confirm and save {statements.length} statements
            </button>
          )}
        </>
      )}
      {stage === "saving" && (
        <div class="status" data-busy="true" role="status">
          <p>
            Saving and checking statement {Math.min(saved + 1, statements.length)} of {statements.length}. Keep this
            page open.
          </p>
          <SaveProgress saved={saved} total={statements.length} />
        </div>
      )}
      <Presence show={stage === "stopped"}>
        {stage === "stopped" && (
          <Notice
            tone="error"
            level={4}
            title={`Import paused after ${String(saved)} confirmed saves`}
            action={
              <>
                {uncertain && save !== undefined && (
                  <CheckSaveButton
                    checking={checking}
                    onCheck={() => {
                      void check(save);
                    }}
                  />
                )}
                {(failure === null || failure.status === "not-saved") && save !== undefined && (
                  <button
                    type="button"
                    onClick={() => {
                      void saveRemaining(save);
                    }}
                  >
                    Resume remaining statements
                  </button>
                )}
              </>
            }
          >
            {failure?.status === "unknown" && (
              <p>{failure.message} Do not retry this save until its outcome is checked.</p>
            )}
            {failure?.status === "saved-not-reloaded" && (
              <p>This statement was saved, but its history could not be read back. Check again before continuing.</p>
            )}
            {failure?.status === "not-saved" && <p>{failure.message}</p>}
            {failure?.status === "stale" && (
              <p>
                Another device changed your history. Nothing from the stopped statement was saved. Return to selection
                and review the remaining statements against the updated history; reconnect in Your data if Google could
                not be checked.
              </p>
            )}
            {failure?.status === "rejected" && (
              <ul>
                {failure.messages.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            )}
            {failure?.status === "damaged" && (
              <p>{failure.message} Do not save more until your history is recovered.</p>
            )}
          </Notice>
        )}
      </Presence>
      {stage === "done" && (
        <>
          <p role="status">
            All selected statements are saved to your spreadsheet and checked. Your portfolio is ready to view.
          </p>
          <a class="primary link-button" href="#overview">
            View your portfolio
          </a>
        </>
      )}
    </>
  );
}
