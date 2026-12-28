import { countOf } from "../../presentation/count-text";
import { Fragment, type JSX } from "preact";
import type { HistoryStep, NetChange } from "../../../../applications/import/history-steps";
import type { RemoteSave } from "../../../../applications/import/import-model";
import type { FundCommand } from "../../../../core/statements/import-plan";
import { type EuroCents, toEuroCents } from "../../../../core/values/money";
import { formatDateLong } from "../../../../core/values/iso-date";
import { Amount } from "../../presentation/privacy/privacy";
import type { Failure, Stage } from "./excel-history-types";
import { SaveProgress } from "../../shared/controls/save-progress";
import { ShowWhen } from "../../shared/ui/show-when";
import { Notice } from "../../shared/controls/notice";
import { SaveOutcome } from "../../presentation/save-outcome";
import { saveText } from "../../presentation/save-text";
import { LiveStatus } from "../../shared/controls/live-status";
import { IssueList } from "../../shared/controls/issue-list";
import { ListRow } from "../../shared/controls/rows/list-row";
import { StatusTag } from "../../shared/controls/status-tag";
import { Button } from "../../shared/controls/actions/button";
import { ButtonLink } from "../../shared/controls/actions/button-link";

/** The money one statement records, said where there is some, so a purchase or a sale is seen again before it is saved. */
function MoneyMoved(props: { readonly commands: readonly FundCommand[] }): JSX.Element {
  const sum = (part: (command: FundCommand) => number): EuroCents | null =>
    toEuroCents(props.commands.reduce((total, command) => total + part(command), 0));
  const parts = [
    ["Put in until then", sum((command) => command.openingNetInvested ?? 0)],
    ["Money added", sum((command) => command.moneyIn)],
    ["Money received", sum((command) => command.moneyOut)],
  ] as const;
  return (
    <>
      {parts.map(([label, cents]) =>
        cents === 0 ? null : (
          <Fragment key={label}>
            . {label}: <Amount cents={cents} />
          </Fragment>
        ),
      )}
    </>
  );
}

/** From the final confirmation to the end: the saves in progress, a pause with its way on, or the finished history. */
export function ExcelConfirmStage(props: {
  readonly stage: Stage;
  readonly statements: readonly HistoryStep[];
  /** What the latest saved statement says was put in, where these change it. */
  readonly changes: readonly NetChange[];
  readonly saved: number;
  readonly save: RemoteSave | undefined;
  readonly saveRemaining: (save: RemoteSave) => Promise<void>;
  readonly failure: Failure | null;
  readonly checking: boolean;
  readonly check: () => void;
  /** The way back or on that stands beside the main action. */
  readonly after: JSX.Element | null;
}): JSX.Element {
  const { stage, statements, saved, save, saveRemaining, failure, checking, check, after } = props;
  const pausedTitle = saveText.excelImport.stoppedAfter(saved);
  const resume = save !== undefined && (
    <Button
      onClick={() => {
        void saveRemaining(save);
      }}
    >
      Resume remaining statements
    </Button>
  );
  return (
    <>
      {stage === "done" ? (
        <Notice tone="success" role="static" title="Your portfolio is up to date">
          <LiveStatus>{saveText.excelImport.done(statements.length)}</LiveStatus>
        </Notice>
      ) : (
        <p class="hint">
          {stage === "confirm" && "Nothing is saved yet. "}
          {saveText.excelImport.progress(statements.length, saved)}
        </p>
      )}
      <ol class="list-rows excel-order">
        {statements.map((statement, index) => (
          <ListRow
            key={statement.commandId}
            title={formatDateLong(statement.date)}
            detail={
              <>
                {countOf(statement.statement.funds.length, "fund")}
                <MoneyMoved commands={statement.commands} />
              </>
            }
            state={
              // Before anything is sent the line above says it of all of them.
              stage === "confirm" ? undefined : (
                <StatusTag tone={index < saved ? "done" : "open"}>
                  {index < saved ? saveText.excelImport.statementSaved : saveText.excelImport.statementNotConfirmed}
                </StatusTag>
              )
            }
            figure={<Amount cents={statement.statement.fundsSubtotal} />}
          />
        ))}
      </ol>
      <ShowWhen value={stage === "confirm" ? props.changes : []}>
        {(changes) => (
          <Notice tone="info" role="static" level={4} title="Money put in changes on a saved statement">
            {changes.map((change) => (
              <p key={change.isin}>
                {change.name}: <Amount cents={change.from} /> becomes <Amount cents={change.to} />. Its gain changes
                with it.
              </p>
            ))}
          </Notice>
        )}
      </ShowWhen>
      {stage === "confirm" && (
        <>
          {save === undefined ? (
            <Notice tone="warning" role="static">
              <p>Connect to Google before saving. No history has been saved.</p>
            </Notice>
          ) : null}
          <div class="step-actions">
            {save !== undefined && (
              <Button
                level="primary"
                onClick={() => {
                  void saveRemaining(save);
                }}
              >
                Yes, save {countOf(statements.length, "statement")}
              </Button>
            )}
            {after}
          </div>
          {save !== undefined && (
            <p class="hint">
              Saves the values, the lists from your bank and your answers about money to your own Google Sheet.
            </p>
          )}
        </>
      )}
      {stage === "saving" && (
        <LiveStatus as="div" class="status" busy>
          <p>
            Saving and checking statement {Math.min(saved + 1, statements.length)} of {statements.length}. Keep this
            page open.
          </p>
          <SaveProgress saved={saved} total={statements.length} />
        </LiveStatus>
      )}
      <SaveOutcome
        level={4}
        outcome={
          stage === "stopped" && failure !== null
            ? {
                answer: failure,
                title: pausedTitle,
                words: (
                  <>
                    <p>{saveText.excelImport.text(failure)}</p>
                    {failure.status === "rejected" && <IssueList items={failure.messages} />}
                  </>
                ),
                next: { "not-saved": resume, stale: null, rejected: null, damaged: null },
              }
            : null
        }
        check={save === undefined ? undefined : { checking, onCheck: check }}
      />
      {/* Every save so far is confirmed, so this pause has no outcome to explain, only statements still to send. */}
      <ShowWhen value={stage === "stopped" && failure === null}>
        <Notice tone="error" level={4} title={pausedTitle} action={resume} />
      </ShowWhen>
      {stage === "done" && (
        <div class="step-actions">
          <ButtonLink level="primary" href="#overview">
            See my portfolio
          </ButtonLink>
          {after}
        </div>
      )}
    </>
  );
}
