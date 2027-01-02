import type { JSX } from "preact";
import { useId, useMemo, useRef, useState } from "preact/hooks";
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
import { sameFunds } from "./steps/same-fund";
import { SameFundQuestion } from "./steps/same-fund-question";
import { EarlierMistake } from "./steps/earlier-mistake";
import { Signed } from "../../presentation/figures/signed-figures";
import { ShowWhen } from "../../shared/ui/show-when";
import { Disclosure } from "../../shared/controls/disclosure";
import { YesOrNo } from "../../shared/controls/choices/yes-or-no";
import { countOf } from "../../presentation/count-text";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { LiveStatus } from "../../shared/controls/live-status";
import { IssueList } from "../../shared/controls/issue-list";
import { Button } from "../../shared/controls/actions/button";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useImportStep } from "./steps/use-import-step";
import { firstUnanswered, trackIn } from "./first-unanswered";
import { LeftOutQuestion, unknownCategories } from "./steps/left-out-question";
import { StatementCheck } from "./steps/statement-check";
import { CashTold } from "./cash-told";
import "./styles/review.css";

/** The answers are given for one history that stays the same, so only the save itself can find them out of date. */
const NO_PROBLEMS: readonly string[] = [];

export function CashQuestions(props: {
  readonly statement: ReviewStatement;
  readonly date: IsoDate;
  readonly ledger: LedgerState;
  readonly cadence?: StatementCadence;
  readonly createRevision: () => string;
  readonly onRecord: (next: LedgerState) => void;
  /** The step before the save takes the place of the questions, or gives it back. */
  readonly onChecking?: (checking: boolean) => void;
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
  /** What the answers come to, while the person says whether it is right. The answers wait behind it. */
  const [checking, setChecking] = useState<{
    readonly request: RecordRequest;
    readonly state: LedgerState;
  } | null>(null);
  const [answers, setAnswers] = useState<CashReviewDraft["answers"]>({});
  const [moneySaid, setMoneyMoved] = useState<"yes" | "no" | "">("");
  const unknown = unknownCategories(props.statement.categories);
  const [same, setSame] = useState<Readonly<Record<string, string>>>({});
  const [leaveOut, setLeaveOut] = useState(false);
  const [leaveOutRefused, setLeaveOutRefused] = useState(false);
  const leaveOutQuestion = useRef<HTMLFieldSetElement>(null);
  /** Money the reader has no rule for is left out only on the person's word, whichever button is pressed. */
  const leaveOutWaits = unknown.length > 0 && !leaveOut;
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
  const moneyQuestion =
    latest === undefined
      ? "Did you buy or sell any funds?"
      : `Did you buy or sell since ${formatDateLong(latest.date)}?`;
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
    return {
      ...BLANK,
      ...(money === undefined ? {} : offeredAnswer(row, money)),
      ...still,
      ...answers[row.isin],
    };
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
    setAnswers((current) => ({
      ...current,
      [isin]: { ...current[isin], ...patch },
    }));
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
    focusAfterRender(() => trackIn(leaveOutQuestion.current));
  }

  /** Shows what valid answers come to. Only the step after this one saves them. */
  function goOn(commands: typeof built.commands, state: LedgerState): void {
    setChecking({ request: requestFor(commands), state });
    props.onChecking?.(true);
    focusAfterRender(`${prefix}-check-heading`);
  }
  function goBack(): void {
    setChecking(null);
    props.onChecking?.(false);
    focusAfterRender(`${prefix}-questions-heading`);
  }

  function record(): void {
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
          ? trackIn(questions.current?.querySelector<HTMLElement>(".choice"))
          : firstUnanswered(questions.current),
      );
      return;
    }
    goOn(built.commands, result.state);
  }

  /** The routine day: every fund is one the portfolio already holds and none had money in or out. */
  const quick = useMemo(() => {
    if (changed || crossed.length > 0 || !needsMoneyQuestion || !rows.every((row) => row.detected === "Held"))
      return null;
    const none = buildAnswers({}, "no");
    if (Object.keys(none.errors).length > 0) return null;
    const preview = applyImport(props.ledger, props.statement, props.date, none.commands, "preview", cadence);
    return preview.ok ? { commands: none.commands, state: preview.state } : null;
  }, [props.ledger, props.statement, props.date, cadence, needsMoneyQuestion, rows, crossed.length, changed]);
  const quickOffered = quick !== null && moneyMoved === "";
  // The one question of a routine day gives its place to the longer one, as a step.
  const head = useRef<HTMLDivElement>(null);
  const place = quickOffered ? "1" : "2";
  useImportStep(head, place, ":scope > :is(.quick-decision, .choice)");
  useHeightGlide(head, place, Infinity, ["--time-notice", "--ease-morph"]);

  function goOnUnmoved(): void {
    if (quick === null) return;
    if (leaveOutWaits) {
      askLeaveOut();
      return;
    }
    goOn(quick.commands, quick.state);
  }

  function chooseMoneyMoved(): void {
    setMoneyMoved("yes");
    // The money fields mount on the render this answer causes, so focus waits for it.
    focusAfterRender(() => questions.current?.querySelector<HTMLInputElement>(".fund-question input[type=text]"));
  }

  /** Where the portfolio stands before this statement, from the same metrics Reports uses. */
  const metricsBefore = useMemo(
    () => (props.ledger.snapshots.length === 0 ? undefined : computeMetrics(props.ledger).at(-1)),
    [props.ledger],
  );
  /** And as it would stand once these answers are recorded; only known when every fund is answered and the result is valid. */
  const afterState = result?.ok === true ? result.state : quickOffered ? quick.state : undefined;
  const after = afterState === undefined ? undefined : computeMetrics(afterState).at(-1);
  const unanswered = Object.keys(built.errors).length;
  const workedOut = (row: PlanRow): boolean => found.get(row.isin)?.paid != null;
  const answered = sameWaits ? 0 : Math.max(0, rows.length - unanswered);

  return (
    <>
      <div class="review-step" hidden={checking !== null}>
        {unknown.length > 0 && (
          <LeftOutQuestion
            categories={unknown}
            checked={leaveOut}
            onCheck={setLeaveOut}
            refused={leaveOutRefused}
            locked={false}
            questionRef={leaveOutQuestion}
          />
        )}
        <section ref={questions} class="questions" aria-labelledby={`${prefix}-questions-heading`}>
          <div class="questions-head" ref={head}>
            <h4 id={`${prefix}-questions-heading`} tabIndex={-1}>
              {latest === undefined ? "How much have you put in?" : "Bought and sold"}
            </h4>
            {latest === undefined ? (
              <p id={`${prefix}-opening-help`}>
                {rows.every(workedOut)
                  ? `Worked out up to ${formatDateLong(props.date)}, from the shares and the average cost in the file. Correct an amount if you paid fees.`
                  : `For each fund, enter everything you paid in up to ${formatDateLong(props.date)}, minus anything you took out. What it is worth is already filled in.${
                      rows.some(workedOut) ? " Amounts already there are worked out from the file." : ""
                    }`}
              </p>
            ) : (
              <p>Switches and payouts count too. Price changes do not.</p>
            )}

            {asked.map((fund) => (
              <SameFundQuestion
                key={fund.isin}
                fund={fund}
                refused={attempted}
                locked={false}
                onAnswer={(answer) => {
                  setSame((current) => ({ ...current, [fund.isin]: answer }));
                }}
              />
            ))}

            {quickOffered && latest !== undefined && (
              <div class="quick-decision" role="group" aria-labelledby={`${prefix}-quick-question`}>
                <p id={`${prefix}-quick-question`} class="quick-question">
                  {moneyQuestion}
                </p>
                <Button level="primary" onClick={goOnUnmoved}>
                  No
                </Button>
                <Button onClick={chooseMoneyMoved}>Yes, I bought or sold</Button>
                {!leaveOutWaits && (
                  <p class="hint">Same funds as your last statement, so there is nothing else to answer.</p>
                )}
              </div>
            )}

            {needsMoneyQuestion && !quickOffered && !sameWaits && (
              <fieldset class="choice" aria-invalid={attempted && moneyMoved === "" ? "true" : undefined}>
                <legend>{moneyQuestion}</legend>
                {changed && (
                  <p class="hint">
                    Some share counts changed since your last statement. The amounts the file can tell are filled in
                    below: check them, and enter the ones that are missing.
                  </p>
                )}
                <YesOrNo question={moneyQuestion} value={moneyMoved} onAnswer={setMoneyMoved} />
                <ShowWhen value={moneyMoved === "yes"}>
                  <EarlierMistake />
                </ShowWhen>
                <Disclosure
                  summary="What counts as buying or selling"
                  description="Extra investments, partial sales, distributions, switches."
                >
                  <p class="hint">
                    Include extra investments, partial sales, cash distributions and switches. New funds and full sales
                    are reviewed separately below. For a switch, enter what you received from the old fund and what you
                    paid into the new one.
                  </p>
                  <p id={`${prefix}-movement-help`} class="hint">
                    <strong>You paid</strong> is what a purchase cost you, and money switched into a fund.{" "}
                    <strong>You received</strong> is the whole amount paid out by sales, withdrawals, cash distributions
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
                  locked={false}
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

            <ShowWhen value={hasErrors && attempted}>
              <LiveStatus class="field-error" urgent>
                Some questions above still need an answer.
              </LiveStatus>
            </ShowWhen>
          </div>
          <aside class="questions-rail" aria-labelledby={`${prefix}-rail-heading`}>
            <h4 id={`${prefix}-rail-heading`}>Ready to continue?</h4>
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
                      ? "Every fund is answered."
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
                <dt>{latest === undefined ? "Net invested" : "Net invested after"}</dt>
                <dd>
                  {after === undefined ? <span class="rail-waiting">Pending</span> : <Amount cents={after.invested} />}
                </dd>
              </div>
              {latest === undefined && (
                <div>
                  <dt>Total gain</dt>
                  <dd>
                    {after === undefined ? <span class="rail-waiting">Pending</span> : <Signed cents={after.gain} />}
                  </dd>
                </div>
              )}
            </dl>
            <ShowWhen value={!quickOffered} class="rail-action">
              <Button level="primary" onClick={record}>
                Continue
              </Button>
            </ShowWhen>
            <p class="hint rail-hint">Nothing is saved yet. You see what it comes to first.</p>
          </aside>
        </section>
      </div>
      {checking !== null && (
        <div class="review-step">
          <StatementCheck
            headingId={`${prefix}-check-heading`}
            request={checking.request}
            state={checking.state}
            problems={NO_PROBLEMS}
            ledger={props.ledger}
            cadence={cadence}
            save={save}
            workbookId={props.workbookId}
            createRevision={props.createRevision}
            onRecord={props.onRecord}
            onSaveLock={props.onSaveLock}
            onBack={goBack}
          >
            <CashTold state={checking.state} />
          </StatementCheck>
        </div>
      )}
    </>
  );
}
