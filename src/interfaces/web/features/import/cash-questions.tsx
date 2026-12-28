import type { JSX } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { type PlanRow, applyImport, planImport, underKnownFunds } from "../../../../core/statements/import-plan";
import { crossedFunds } from "../../../../core/statements/crossed-funds";
import type { StatementSource } from "../../../../applications/ledger/ledger-service";
import type { RecordRequest, RemoteSave } from "../../../../applications/import/import-model";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import type { LedgerState, StatementCadence } from "../../../../core/portfolio/ledger";
import { computeMetrics } from "../../../../core/portfolio/metrics";
import { Amount } from "../../presentation/privacy/privacy";
import type { ReviewStatement } from "../../../../applications/import/import-model";
import { type Answer, BLANK, type CashReviewDraft, build } from "./cash-answers";
import { countChanged, foundMoney, offeredAnswer, sharesUnder, withoutShares } from "./money/found-money";
import type { StatementUnits } from "../../../../core/portfolio/share-price";
import { FundQuestion } from "./cash-fund-question";
import { CashSummary } from "./cash-summary";
import { sameFunds } from "./steps/same-fund";
import { SameFundQuestion } from "./steps/same-fund-question";
import { EarlierMistake } from "./steps/earlier-mistake";
import { Signed } from "../../presentation/signed-figures";
import { ChangeOutlook } from "./saved/change-outlook";
import { ShowWhen } from "../../shared/ui/show-when";
import { Disclosure } from "../../shared/controls/disclosure";
import { PendingButton } from "../../shared/controls/pending-button";
import { RadioChoices } from "../../shared/controls/radio-choices";
import { countOf } from "../../presentation/count-text";
import { saveText } from "../../presentation/save-text";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { LiveStatus } from "../../shared/controls/live-status";
import { IssueList } from "../../shared/controls/issue-list";
import { Button } from "../../shared/controls/actions/button";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useImportStep } from "./steps/use-import-step";
import { LeftOutQuestion, unknownCategories } from "./steps/left-out-question";
import { useStatementSave } from "./steps/use-statement-save";
import "./styles/review.css";

const MONEY_MOVED_CHOICES = [
  ["yes", "Yes, money went in or out"],
  ["no", "No money moved"],
] as const;

export function CashQuestions(props: {
  readonly statement: ReviewStatement;
  readonly date: IsoDate;
  readonly ledger: LedgerState;
  readonly cadence?: StatementCadence;
  readonly createRevision: () => string;
  readonly onRecord: (next: LedgerState) => void;
  /** Collect a reviewed decision locally for a later, explicit whole-history confirmation. */
  readonly onReview?: (request: RecordRequest, next: LedgerState) => void;
  readonly initialDraft?: CashReviewDraft;
  readonly onDraft?: (draft: CashReviewDraft) => void;
  /** Present once the user has connected a spreadsheet. Without it, a statement is kept in this tab only. */
  readonly save?: RemoteSave;
  /** The spreadsheet connected now. A save keeps the one it was sent to, so a check never looks in another. */
  readonly workbookId: string | undefined;
  /** The bank statement being imported, saved with the month so the ledger can always be rebuilt from it. */
  readonly source?: StatementSource;
  readonly onSaveLock?: (locked: boolean) => void;
  /**
   * Funds the history knows by name, by the ISIN the bank listed them under before. Given, a fund typed by name and one
   * the file lists can be joined (FD-039); left out where they cannot, as when earlier history is put before the saved one.
   */
  readonly listed?: Readonly<Record<string, string>>;
  /** The shares of the statements already saved. Given, a changed share count is found and its money offered (FD-040). */
  readonly units?: readonly StatementUnits[];
}): JSX.Element {
  const prefix = useId();
  const questions = useRef<HTMLElement>(null);
  const focusAfterRender = useFocusAfterRender();
  const { save } = props;
  const sending = useStatementSave({
    save,
    workbookId: props.workbookId,
    ledger: props.ledger,
    onRecord: props.onRecord,
    onSaveLock: props.onSaveLock,
  });
  const { busy, locked, stale } = sending;
  const [answers, setAnswers] = useState<CashReviewDraft["answers"]>(props.initialDraft?.answers ?? {});
  const [moneySaid, setMoneyMoved] = useState<"yes" | "no" | "">(props.initialDraft?.moneyMoved ?? "");
  const unknown = unknownCategories(props.statement.categories);
  const [same, setSame] = useState(props.initialDraft?.same ?? {});
  const [leaveOut, setLeaveOut] = useState(props.initialDraft?.leaveOut ?? false);
  const [leaveOutRefused, setLeaveOutRefused] = useState(false);
  const leaveOutBox = useRef<HTMLInputElement>(null);
  /** Money the reader has no rule for is left out only on the person's word, whichever button is pressed. */
  const leaveOutWaits = unknown.length > 0 && !leaveOut;
  useEffect(() => {
    props.onDraft?.({ answers, moneyMoved: moneySaid, leaveOut, same });
  }, [answers, moneySaid, leaveOut, same, props.onDraft]);
  const [attempted, setAttempted] = useState(false);

  const cadence = props.cadence ?? props.save?.cadence ?? "monthly";
  const { asked, joined } =
    props.listed === undefined
      ? { asked: [], joined: [] }
      : sameFunds(props.ledger, props.statement, props.listed, same);
  /** Which funds the file lists comes first: every question about money depends on it. */
  const sameWaits = asked.some((fund) => fund.answer === "");
  const rows = planImport(props.ledger, underKnownFunds(props.statement, joined));
  const listedAs = (isin: string): string | undefined => joined.find((fund) => fund.isin === isin)?.listedAs;
  const latest = props.ledger.snapshots[props.ledger.snapshots.length - 1];
  const before = props.units?.find((statement) => statement.date === latest?.date);
  const now = sharesUnder(props.statement.shares, joined);
  const found = new Map(rows.map((row) => [row.isin, foundMoney(row, before, now)]));
  const changed = [...found.values()].some(countChanged);
  /** A share count that changed answers the question about money until the person does. */
  const moneyMoved = moneySaid === "" && changed ? "yes" : moneySaid;
  /** What stands in the fields of a fund: what was typed, over what the file offers. */
  const answerOf = (row: PlanRow): Answer => {
    const money = found.get(row.isin);
    const still = changed && money?.move?.kind === "same" ? { moneyIn: "0", moneyOut: "0" } : {};
    return { ...BLANK, ...(money === undefined ? {} : offeredAnswer(row, money)), ...still, ...answers[row.isin] };
  };
  const filled = Object.fromEntries(rows.map((row) => [row.isin, answerOf(row)]));
  const buildAnswers = (
    given: Readonly<Record<string, Answer>>,
    moved: typeof moneyMoved,
  ): ReturnType<typeof build> => {
    const built = build(rows, given, moved);
    const commands = built.commands.map((command) => {
      const isin = listedAs(command.isin);
      return isin === undefined ? command : { ...command, listedAs: isin };
    });
    return { ...built, commands };
  };
  const needsMoneyQuestion = rows.some((row) => row.detected === "Held" || row.detected === "Reappeared");
  const built = buildAnswers(filled, needsMoneyQuestion ? moneyMoved : "no");
  const hasErrors = sameWaits || Object.keys(built.errors).length > 0;
  /** A sheet that swaps two known funds adds up, so nothing else would stop it. Answers cannot settle it. */
  const crossed = crossedFunds(props.ledger, underKnownFunds(props.statement, joined));
  const result =
    crossed.length > 0
      ? ({ ok: false, issues: crossed } as const)
      : hasErrors
        ? null
        : applyImport(props.ledger, props.statement, props.date, built.commands, "preview", cadence);

  function update(isin: string, patch: Partial<Answer>): void {
    setAnswers((current) => ({ ...current, [isin]: { ...current[isin], ...patch } }));
  }

  /** What is sent to be recorded: the statement, the answers and the sheet it is kept with. */
  function requestFor(commands: typeof built.commands): RecordRequest {
    const { source } = props;
    return {
      date: props.date,
      statement: withoutShares(props.statement),
      commands,
      ...(source === undefined ? {} : { source }),
    };
  }

  function askLeaveOut(): void {
    setLeaveOutRefused(true);
    focusAfterRender(() => leaveOutBox.current);
  }

  /** Saves commands that have already been validated into a recordable result. */
  function submit(commands: typeof built.commands, state: LedgerState): void {
    if (props.onReview !== undefined) {
      props.onReview(requestFor(commands), state);
      return;
    }
    if (save !== undefined) {
      void sending.send(requestFor(commands));
      return;
    }
    const final = applyImport(props.ledger, props.statement, props.date, commands, props.createRevision(), cadence);
    if (final.ok) props.onRecord(final.state);
  }

  function record(): void {
    if (locked) return;
    setAttempted(true);
    if (leaveOutWaits) {
      askLeaveOut();
      return;
    }
    if (sameWaits) {
      focusAfterRender(() =>
        questions.current?.querySelector<HTMLElement>(
          '.same-fund[aria-invalid] input, .same-fund [aria-invalid="true"]',
        ),
      );
      return;
    }
    if (result === null || !result.ok) {
      focusAfterRender(() =>
        needsMoneyQuestion && moneyMoved === ""
          ? questions.current?.querySelector<HTMLInputElement>(".choice input")
          : questions.current?.querySelector<HTMLElement>('[data-invalid="true"] input, .review-problem'),
      );
      return;
    }
    submit(built.commands, result.state);
  }

  /** The routine day: every fund is one the portfolio already holds and none had money in or out. */
  const quick = useMemo(() => {
    if (
      changed ||
      crossed.length > 0 ||
      props.onReview !== undefined ||
      !needsMoneyQuestion ||
      !rows.every((row) => row.detected === "Held")
    )
      return null;
    const none = buildAnswers({}, "no");
    if (Object.keys(none.errors).length > 0) return null;
    const preview = applyImport(props.ledger, props.statement, props.date, none.commands, "preview", cadence);
    return preview.ok ? { commands: none.commands, state: preview.state } : null;
  }, [
    props.ledger,
    props.statement,
    props.date,
    props.onReview,
    cadence,
    needsMoneyQuestion,
    rows,
    crossed.length,
    changed,
  ]);
  const quickOffered = quick !== null && moneyMoved === "";
  // The one question of a routine day gives its place to the longer one, as a step.
  const head = useRef<HTMLDivElement>(null);
  const place = quickOffered ? "1" : "2";
  useImportStep(head, place, ":scope > :is(.quick-decision, .choice)");
  useHeightGlide(head, place, Infinity, ["--time-notice", "--ease-morph"]);

  function recordNothingMoved(): void {
    if (quick === null || locked) return;
    if (leaveOutWaits) {
      askLeaveOut();
      return;
    }
    setMoneyMoved("no");
    submit(quick.commands, quick.state);
  }

  function chooseMoneyMoved(): void {
    setMoneyMoved("yes");
    // The money fields mount on the render this answer causes, so focus waits for it.
    focusAfterRender(() => questions.current?.querySelector<HTMLInputElement>(".fund-question input[type=text]"));
  }

  /** Where the portfolio stands before this statement, from the same metrics Month by month uses. */
  const metricsBefore = useMemo(
    () => (props.ledger.snapshots.length === 0 ? undefined : computeMetrics(props.ledger).at(-1)),
    [props.ledger],
  );
  /** And as it would stand once these answers are recorded; only known when every fund is answered and the result is valid. */
  const afterState = result?.ok === true ? result.state : quickOffered ? quick.state : undefined;
  const after = afterState === undefined ? undefined : computeMetrics(afterState).at(-1);
  const outlook = props.save?.outlook;
  const outcome = outlook === undefined || afterState === undefined ? undefined : outlook.after(afterState);
  /** A correction the later statements cannot follow is never sent. */
  const blocked = outcome?.ok === false;
  const unanswered = Object.keys(built.errors).length;
  const answered = sameWaits ? 0 : Math.max(0, rows.length - unanswered);

  return (
    <>
      {unknown.length > 0 && (
        <LeftOutQuestion
          categories={unknown}
          checked={leaveOut}
          onCheck={setLeaveOut}
          refused={leaveOutRefused}
          locked={locked}
          inputRef={leaveOutBox}
        />
      )}
      <section ref={questions} class="questions" aria-labelledby={`${prefix}-questions-heading`}>
        <div class="questions-head" ref={head}>
          <h4 id={`${prefix}-questions-heading`} tabIndex={-1}>
            {latest === undefined ? "How much have you put in?" : "Money in and out"}
          </h4>
          {latest === undefined ? (
            <p id={`${prefix}-opening-help`}>
              For each fund, enter everything you paid in up to {formatDateLong(props.date)}, minus anything you took
              out. This is not what the fund is worth: the values are already filled in.
              {rows.some((row) => found.get(row.isin)?.paid != null) &&
                " Amounts already there are worked out from the shares and the average cost in the file: correct them if you paid fees."}
            </p>
          ) : (
            <p>Since {formatDateLong(latest.date)}, count money paid in or received. Exclude price changes.</p>
          )}

          {asked.map((fund) => (
            <SameFundQuestion
              key={fund.isin}
              fund={fund}
              refused={attempted}
              locked={locked}
              onAnswer={(answer) => {
                setSame((current) => ({ ...current, [fund.isin]: answer }));
              }}
            />
          ))}

          {quickOffered && latest !== undefined && (
            <div class="quick-decision" role="group" aria-labelledby={`${prefix}-quick-question`}>
              <p id={`${prefix}-quick-question`} class="quick-question">
                Did money go in or out since {formatDateLong(latest.date)}?
              </p>
              <PendingButton
                level="primary"
                busy={busy}
                label="No money moved, save"
                busyLabel={sending.busyLabel}
                onClick={recordNothingMoved}
                disabled={locked || stale || blocked}
              />
              <Button onClick={chooseMoneyMoved} disabled={locked}>
                Yes, money went in or out
              </Button>
              {!leaveOutWaits && (
                <p class="hint">Same funds as your last statement, so there is nothing else to answer.</p>
              )}
            </div>
          )}

          {needsMoneyQuestion && !quickOffered && !sameWaits && (
            <fieldset
              class="choice"
              disabled={locked}
              aria-invalid={attempted && moneyMoved === "" ? "true" : undefined}
            >
              <legend>Did money go in or out?</legend>
              {changed && (
                <p class="hint">
                  Some share counts changed since your last statement. The amounts the file can tell are filled in
                  below: check them, and enter the ones that are missing.
                </p>
              )}
              <div class="radio-pair">
                <RadioChoices
                  name={`${prefix}-money-moved`}
                  value={moneyMoved}
                  choices={MONEY_MOVED_CHOICES}
                  onChoose={setMoneyMoved}
                />
              </div>
              <ShowWhen value={moneyMoved === "yes"}>
                <EarlierMistake />
              </ShowWhen>
              <Disclosure
                summary="What counts as money in or out"
                description="Extra investments, partial sales, distributions, switches."
              >
                <p class="hint">
                  Include extra investments, partial sales, cash distributions and switches. New funds and full sales
                  are reviewed separately below. For a switch, record money received from the old fund and money added
                  to the new one.
                </p>
                <p id={`${prefix}-movement-help`} class="hint">
                  <strong>Money added</strong> is contributions and money switched into a fund.{" "}
                  <strong>Money received</strong> is the whole amount paid out by sales, withdrawals, cash distributions
                  and switches out, not just the profit. Enter 0 where there was none.
                </p>
              </Disclosure>
            </fieldset>
          )}
        </div>
        <div class="questions-body">
          {(sameWaits ? [] : rows).map((row) => {
            const answer = answerOf(row);
            const error = built.errors[row.isin];
            const showMoney = moneyMoved === "yes" && (row.detected === "Held" || row.detected === "Reappeared");
            return (
              <FundQuestion
                key={row.isin}
                row={row}
                listedAs={listedAs(row.isin)}
                answer={answer}
                found={found.get(row.isin)}
                error={error}
                showMoney={showMoney}
                attempted={attempted}
                locked={locked}
                prefix={prefix}
                update={update}
              />
            );
          })}
        </div>
        <div class="questions-foot">
          <ShowWhen value={result?.ok === false && result.issues}>
            {(issues) => (
              <LiveStatus as="div" class="review-problem" urgent tabIndex={-1}>
                <h4>This cannot be recorded yet</h4>
                <IssueList items={issues.map((issue) => issue.message)} />
              </LiveStatus>
            )}
          </ShowWhen>

          <ShowWhen value={result?.ok === true && result}>
            {(result) => <CashSummary result={result} rows={rows} prefix={prefix} date={props.date} />}
          </ShowWhen>

          <ShowWhen value={hasErrors && attempted}>
            <LiveStatus class="field-error" urgent>
              Some questions above still need an answer.
            </LiveStatus>
          </ShowWhen>
          {sending.outcome}
        </div>
        <aside class="questions-rail" aria-labelledby={`${prefix}-rail-heading`}>
          <h4 id={`${prefix}-rail-heading`}>
            {props.onReview === undefined ? "Ready to save?" : "Ready to continue?"}
          </h4>
          <p class="rail-date">{formatDateLong(props.date)}</p>
          <ShowWhen value={rows.length > 0 && !quickOffered && !sameWaits}>
            <progress class="rail-progress" value={answered} max={rows.length} aria-label="Funds answered">
              {answered} of {rows.length}
            </progress>
          </ShowWhen>
          <LiveStatus class="rail-status" quietAtFirst>
            {leaveOutWaits
              ? "First say whether the money not counted can be left out."
              : sameWaits
                ? "First say whether the funds are the same."
                : quickOffered
                  ? "Same funds as your last statement. Nothing else to answer."
                  : result?.ok === true
                    ? "Every fund is answered. Ready to continue."
                    : rows.length === 0
                      ? "No funds to answer."
                      : `${String(answered)} of ${countOf(rows.length, "fund")} answered.`}
          </LiveStatus>
          <dl class="facts stacked">
            {latest !== undefined && (
              <div>
                <dt>Net invested before</dt>
                <dd>
                  <Amount cents={metricsBefore?.invested ?? null} />
                </dd>
              </div>
            )}
            <div>
              <dt>{latest === undefined ? "You have put in" : "Net invested after"}</dt>
              <dd>
                {after === undefined ? <span class="rail-waiting">Pending</span> : <Amount cents={after.invested} />}
              </dd>
            </div>
            {latest === undefined && (
              <div>
                <dt>Your gain so far</dt>
                <dd>
                  {after === undefined ? <span class="rail-waiting">Pending</span> : <Signed cents={after.gain} />}
                </dd>
              </div>
            )}
          </dl>
          {outlook !== undefined && outcome !== undefined && (
            <ChangeOutlook current={outlook.current} changed={outcome} />
          )}
          <ShowWhen value={!quickOffered} class="rail-action">
            <PendingButton
              level="primary"
              busy={busy}
              label={props.onReview === undefined ? "Confirm and record" : "Keep these answers and continue"}
              busyLabel={sending.busyLabel}
              onClick={record}
              disabled={locked || stale || blocked}
            />
          </ShowWhen>
          <p class="hint rail-hint">
            {props.onReview !== undefined
              ? "Nothing is saved until you review the complete history and confirm."
              : props.save === undefined
                ? saveText.notConnected
                : "Saves to your connected Google Sheet."}
          </p>
        </aside>
      </section>
    </>
  );
}
