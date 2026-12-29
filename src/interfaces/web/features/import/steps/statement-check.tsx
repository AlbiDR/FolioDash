import type { ComponentChildren, JSX } from "preact";
import type { LedgerState, StatementCadence } from "../../../../../core/portfolio/ledger";
import { applyImport } from "../../../../../core/statements/import-plan";
import { latestStep } from "../../../../../core/statements/statement-step";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { type EuroCents, subtractCents, ZERO_CENTS } from "../../../../../core/values/money";
import type { RecordRequest, RemoteSave } from "../../../../../applications/import/import-model";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { saveText } from "../../../presentation/save-text";
import { Signed } from "../../../presentation/figures/signed-figures";
import { Button } from "../../../shared/controls/actions/button";
import { IssueList } from "../../../shared/controls/issue-list";
import { Notice } from "../../../shared/controls/notice";
import { PendingButton } from "../../../shared/controls/pending-button";
import { ShowWhen } from "../../../shared/ui/show-when";
import { ChangeOutlook } from "../../../presentation/statement-fix/change-outlook";
import { useStatementSave } from "./use-statement-save";
import { Fact, FirstResult, WorthNow } from "./first-result";

const less = (cents: EuroCents): EuroCents | null => subtractCents(ZERO_CENTS, cents);
/** What the statement comes to: where the portfolio was, the money that moved, what the funds did, and where it is now. */
function Result(props: { readonly state: LedgerState; readonly children: ComponentChildren }): JSX.Element | null {
  const { state } = props;
  const hidden = usePrivacy();
  const now = state.snapshots.at(-1);
  if (now === undefined) return null;
  const step = latestStep(state);
  const before = state.snapshots.at(-2);
  if (step === null || before === undefined) return <FirstResult state={state} />;
  const { portfolio } = step;
  return (
    <div class="manual-result">
      <div>
        <dl class="facts stacked">
          <Fact label={`On ${formatDateLong(before.date)}`}>
            <Amount cents={portfolio.before} />
          </Fact>
          {portfolio.moneyIn > 0 && (
            <Fact label="You paid in">
              <Amount cents={portfolio.moneyIn} signed />
            </Fact>
          )}
          {portfolio.moneyOut > 0 && (
            <Fact label="You received">
              <Amount cents={less(portfolio.moneyOut)} signed />
            </Fact>
          )}
          <Fact
            label={
              hidden ? "Your funds gained or lost" : portfolio.result < 0 ? "Your funds lost" : "Your funds gained"
            }
          >
            <Signed cents={portfolio.result} />
          </Fact>
        </dl>
        <WorthNow date={now.date} cents={now.fundsSubtotal} />
        {portfolio.moneyIn + portfolio.moneyOut > 0 && (
          <p class="hint">Money you pay in or take out is not a gain or a loss.</p>
        )}
      </div>
      <div class="manual-told">{props.children}</div>
    </div>
  );
}

/**
 * The step before one statement is saved, typed by hand or read from a bank file: everything that was said, as one result.
 * It judges nothing. A wrong figure shows here as what it would do to the portfolio, and only the person's yes saves it.
 */
export function StatementCheck(props: {
  readonly headingId: string;
  readonly request: RecordRequest;
  /** The history as it will be once this is saved. */
  readonly state: LedgerState;
  /** What was said of each fund. A first statement lists its funds itself. */
  readonly children: ComponentChildren;
  /** Why it can no longer be recorded, once the spreadsheet holds something newer. */
  readonly problems: readonly string[];
  readonly ledger: LedgerState;
  readonly cadence: StatementCadence;
  readonly save: RemoteSave | undefined;
  readonly workbookId: string | undefined;
  readonly createRevision: () => string;
  readonly onRecord: (next: LedgerState) => void;
  readonly onSaveLock: ((locked: boolean) => void) | undefined;
  readonly onBack: () => void;
}): JSX.Element {
  const { request, state, ledger, save } = props;
  const sending = useStatementSave({
    save,
    workbookId: props.workbookId,
    ledger,
    onRecord: props.onRecord,
    onSaveLock: props.onSaveLock,
  });
  const outlook = save?.outlook;
  const changed = outlook?.after(state);

  function record(): void {
    if (save !== undefined) {
      void sending.send(request);
      return;
    }
    const { statement, date, commands } = request;
    const final = applyImport(ledger, statement, date, commands, props.createRevision(), props.cadence);
    if (final.ok) props.onRecord(final.state);
  }

  return (
    <div class="manual-check">
      <header>
        <h3 id={props.headingId} tabIndex={-1}>
          Is this right?
        </h3>
        <p class="hint">Nothing is saved yet.</p>
      </header>
      <Result state={state}>{props.children}</Result>
      {outlook !== undefined && changed !== undefined && <ChangeOutlook current={outlook.current} changed={changed} />}
      <ShowWhen value={!sending.locked && props.problems}>
        {(problems) => (
          <Notice tone="error" level={4} title="This can no longer be recorded">
            <IssueList items={problems} />
          </Notice>
        )}
      </ShowWhen>
      <div class="manual-outcome">{sending.outcome}</div>
      <div class="step-actions">
        <PendingButton
          level="primary"
          busy={sending.busy}
          label="Yes, save it"
          busyLabel={sending.busyLabel}
          disabled={sending.locked || sending.stale || changed?.ok === false || props.problems.length > 0}
          onClick={record}
        />
        <Button disabled={sending.locked} onClick={props.onBack}>
          No, go back
        </Button>
      </div>
      <p class="hint">{save === undefined ? saveText.notConnected : "Saves to your own Google Sheet."}</p>
    </div>
  );
}
