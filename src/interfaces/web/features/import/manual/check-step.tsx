import type { ComponentChildren, JSX } from "preact";
import type { LedgerState, StatementCadence } from "../../../../../core/portfolio/ledger";
import { statementAmounts } from "../../../../../core/portfolio/metrics";
import { applyImport } from "../../../../../core/statements/import-plan";
import { latestStep, type StatementStep } from "../../../../../core/statements/statement-step";
import { formatDateLong } from "../../../../../core/values/iso-date";
import { type EuroCents, subtractCents, ZERO_CENTS } from "../../../../../core/values/money";
import type { RemoteSave } from "../../../../../applications/import/import-model";
import { Amount, usePrivacy } from "../../../presentation/privacy/privacy";
import { saveText } from "../../../presentation/save-text";
import { Signed } from "../../../presentation/signed-figures";
import { Button } from "../../../shared/controls/actions/button";
import { IssueList } from "../../../shared/controls/issue-list";
import { Notice } from "../../../shared/controls/notice";
import { PendingButton } from "../../../shared/controls/pending-button";
import { ShowWhen } from "../../../shared/ui/show-when";
import { ChangeOutlook } from "../saved/change-outlook";
import { KeptShares } from "../shares/kept-shares";
import { useStatementSave } from "../steps/use-statement-save";
import { dayBeside, type ManualOutcome } from "./manual-path";

const less = (cents: EuroCents): EuroCents | null => subtractCents(ZERO_CENTS, cents);
const size = (cents: EuroCents): EuroCents | null => (cents < 0 ? less(cents) : cents);

/** Whether the funds gained or lost, in a word that says neither while amounts are hidden. */
function gainWord(cents: EuroCents, hidden: boolean): string {
  return hidden ? "Gain or loss" : cents < 0 ? "Lost" : "Gained";
}

/** What happened to one fund, in the order it was told: the money first, then what the fund did itself. */
function FundNote(props: {
  readonly step: StatementStep;
  readonly fresh: boolean;
  readonly sold: boolean;
}): JSX.Element {
  const { step, fresh, sold } = props;
  const hidden = usePrivacy();
  const parts: [string, EuroCents | null][] = [
    ...(fresh || step.moneyIn > 0 ? [[fresh ? "New, put in" : "Added", step.moneyIn] as [string, EuroCents]] : []),
    ...(sold || step.moneyOut > 0 ? [[sold ? "Sold for" : "Took out", step.moneyOut] as [string, EuroCents]] : []),
    ...(step.result === 0 ? [] : [[gainWord(step.result, hidden), size(step.result)] as [string, EuroCents | null]]),
  ];
  if (parts.length === 0) return <span class="table-note">No change</span>;
  return (
    <>
      {parts.map(([word, cents]) => (
        <span key={word} class="table-note">
          {word} <Amount cents={cents} />
        </span>
      ))}
    </>
  );
}

function FundTable(props: {
  readonly label: string;
  readonly heads: readonly [string, string];
  readonly rows: readonly {
    readonly isin: string;
    readonly name: string;
    readonly note?: ComponentChildren;
    readonly cells: readonly [EuroCents, EuroCents];
  }[];
}): JSX.Element {
  return (
    <table class="data-table" aria-label={props.label}>
      <thead>
        <tr>
          <th scope="col">Fund</th>
          <th scope="col">{props.heads[0]}</th>
          <th scope="col">{props.heads[1]}</th>
        </tr>
      </thead>
      <tbody>
        {props.rows.map((row) => (
          <tr key={row.isin}>
            <th scope="row">
              {row.name}
              {row.note}
            </th>
            <td>
              <Amount cents={row.cells[0]} />
            </td>
            <td>
              <Amount cents={row.cells[1]} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Fact(props: { readonly label: string; readonly children: ComponentChildren }): JSX.Element {
  return (
    <div>
      <dt>{props.label}</dt>
      <dd>{props.children}</dd>
    </div>
  );
}

/** What the statement comes to: where the portfolio was, the money that moved, what the funds did, and where it is now. */
function Result(props: { readonly state: LedgerState }): JSX.Element | null {
  const { state } = props;
  const hidden = usePrivacy();
  const now = state.snapshots.at(-1);
  if (now === undefined) return null;
  const step = latestStep(state);
  const before = state.snapshots.at(-2);
  const held = state.funds.flatMap((fund) => {
    const holding = now.holdings[fund.isin];
    // A fund that was sold earlier has nothing to say here.
    return holding === undefined || holding.action === "Closed" ? [] : [{ fund, holding }];
  });
  const total = (
    <p class="manual-now">
      <span>On {formatDateLong(now.date)}</span>
      <strong>
        <Amount cents={now.fundsSubtotal} />
      </strong>
    </p>
  );
  if (step === null || before === undefined) {
    const { invested, gain } = statementAmounts(now);
    return (
      <div class="manual-result">
        <div>
          <dl class="facts stacked">
            <Fact label="You have put in">
              <Amount cents={invested} />
            </Fact>
            <Fact label="Your gain so far">
              <Signed cents={gain} />
            </Fact>
          </dl>
          {total}
        </div>
        <FundTable
          label="Each fund"
          heads={["Put in", "Worth"]}
          rows={held.map(({ fund, holding }) => ({
            isin: fund.isin,
            name: fund.name,
            cells: [holding.netInvested, holding.value],
          }))}
        />
      </div>
    );
  }
  const { portfolio, gain } = step;
  return (
    <div class="manual-result">
      <div>
        <dl class="facts stacked">
          <Fact label={`On ${formatDateLong(before.date)}`}>
            <Amount cents={portfolio.before} />
          </Fact>
          {portfolio.moneyIn > 0 && (
            <Fact label="You added">
              <Amount cents={portfolio.moneyIn} signed />
            </Fact>
          )}
          {portfolio.moneyOut > 0 && (
            <Fact label="You took out">
              <Amount cents={less(portfolio.moneyOut)} signed />
            </Fact>
          )}
          {portfolio.moneyIn === 0 && portfolio.moneyOut === 0 && <Fact label="You added or took out">Nothing</Fact>}
          <Fact
            label={
              hidden ? "Your funds gained or lost" : portfolio.result < 0 ? "Your funds lost" : "Your funds gained"
            }
          >
            <Signed cents={portfolio.result} />
          </Fact>
        </dl>
        {total}
        <p class="hint">
          Your gain goes from <Amount cents={gain.before} /> to{" "}
          <span class="manual-gain">
            <Amount cents={gain.now} />.
          </span>
          {portfolio.moneyOut > 0 && " Money you take out is not a loss."}
          {portfolio.moneyIn > 0 && " Money you add is not a gain."}
        </p>
      </div>
      <FundTable
        label="What changed in each fund"
        heads={[dayBeside(before.date, now.date), dayBeside(now.date, before.date)]}
        rows={held.map(({ fund, holding }) => {
          const own = step.funds[fund.isin];
          return {
            isin: fund.isin,
            name: fund.name,
            note: own !== undefined && (
              <FundNote
                step={own}
                fresh={holding.action === "Add" || holding.action === "Reopen"}
                sold={holding.action === "Close"}
              />
            ),
            cells: [own?.before ?? ZERO_CENTS, holding.value],
          };
        })}
      />
    </div>
  );
}

/**
 * The third step: everything that was said, as one result. It judges nothing. A figure typed by mistake shows here as what it
 * would do to the portfolio, and only the person's yes saves it.
 */
export function CheckStep(props: {
  readonly headingId: string;
  readonly outcome: Extract<ManualOutcome, { readonly ok: true }>;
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
  const { outcome, ledger, save } = props;
  const { request } = outcome;
  const sending = useStatementSave({
    save,
    workbookId: props.workbookId,
    ledger,
    onRecord: props.onRecord,
    onSaveLock: props.onSaveLock,
  });
  const outlook = save?.outlook;
  const changed = outlook?.after(outcome.state);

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
      <Result state={outcome.state} />
      {Object.keys(outcome.kept).length > 0 && <KeptShares rows={outcome.rows} kept={outcome.kept} />}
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
