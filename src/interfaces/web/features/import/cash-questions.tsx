import type { JSX } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { applyImport, planImport } from "../../../../core/statements/import-plan";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import type { StatementSource } from "../../../../applications/ledger/ledger-service";
import type {
  CheckResult,
  RecordRequest,
  RecordResult,
  RemoteSave,
} from "../../../../applications/import/import-model";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import type { LedgerState, StatementCadence } from "../../../../core/portfolio/ledger";
import { computeMetrics } from "../../../../core/portfolio/metrics";
import { Amount } from "../../presentation/privacy/privacy";
import type { ReviewStatement } from "../../../../applications/import/import-model";
import { type Answer, BLANK, type CashReviewDraft, build } from "./cash-answers";
import { FundQuestion } from "./cash-fund-question";
import { CashSummary } from "./cash-summary";
import { ChangeOutlook } from "./saved/change-outlook";
import { ShowWhen } from "../../shared/ui/show-when";
import { Presence } from "../../shared/ui/presence";
import { KeptShares } from "./shares/kept-shares";
import { type ShareReview, settleShares } from "./shares/share-answers";
import { useReportedLock } from "../../shared/hooks/use-reported-lock";
import { Disclosure } from "../../shared/controls/disclosure";
import { PendingButton } from "../../shared/controls/pending-button";
import { RadioChoices } from "../../shared/controls/radio-choices";
import { countOf } from "../../presentation/count-text";
import { SaveOutcome, type SaveToExplain } from "../../presentation/save-outcome";
import { type CheckProblem, type SaveProblem, saveText } from "../../presentation/save-text";
import { type SentSave, useSaveCheck } from "../../presentation/use-save-check";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { LiveStatus } from "../../shared/controls/live-status";
import { IssueList } from "../../shared/controls/issue-list";
import { Button } from "../../shared/controls/actions/button";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useImportStep } from "./steps/use-import-step";
import "./styles/review.css";

const MONEY_MOVED_CHOICES = [
  ["yes", "Yes, money went in or out"],
  ["no", "No money moved"],
] as const;

type SaveState =
  | { readonly name: "idle" }
  | { readonly name: "saving"; readonly checking?: boolean }
  /** The save, or a check of it, was answered, and the answer still has to be explained. */
  | { readonly name: "answered"; readonly answer: SaveProblem | CheckProblem };

/** The notice for an answer. A rejection lists its reasons. */
function explain(answer: SaveProblem | CheckProblem): SaveToExplain<SaveProblem | CheckProblem> {
  const { statement } = saveText;
  const [title, text] =
    answer.status === "not-recorded" || answer.status === "cannot-tell"
      ? [statement.checkedTitle[answer.status], statement.checked(answer)]
      : [statement.title[answer.status], statement.text(answer)];
  return {
    answer,
    title,
    words: (
      <>
        <p>{text}</p>
        {answer.status === "rejected" && <IssueList items={answer.messages} />}
      </>
    ),
  };
}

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
  /** Instead of a source: the shares of a statement typed by hand, which these answers still settle. */
  readonly shares?: ShareReview;
  readonly onSaveLock?: (locked: boolean) => void;
}): JSX.Element {
  const [saving, setSaving] = useState<SaveState>({ name: "idle" });
  const prefix = useId();
  const inFlight = useRef(false);
  const questions = useRef<HTMLElement>(null);
  const focusAfterRender = useFocusAfterRender();
  const locked = saving.name === "saving" || (saving.name === "answered" && isUncertainSave(saving.answer));
  const stale = saving.name === "answered" && saving.answer.status === "stale";
  const savingLabel = saving.name === "saving" && saving.checking === true ? "Checking the save…" : "Saving statement…";
  useReportedLock(locked, props.onSaveLock);
  // One id per user action. It is kept across a failed attempt so a retry cannot be recorded twice.
  const [sent, setSent] = useState<SentSave | null>(null);
  const { check } = useSaveCheck({ save: props.save, workbookId: props.workbookId, sent });
  const [answers, setAnswers] = useState<Readonly<Record<string, Answer>>>(props.initialDraft?.answers ?? {});
  const [moneyMoved, setMoneyMoved] = useState<"yes" | "no" | "">(props.initialDraft?.moneyMoved ?? "");
  useEffect(() => {
    props.onDraft?.({ answers, moneyMoved });
  }, [answers, moneyMoved, props.onDraft]);
  const [attempted, setAttempted] = useState(false);

  const cadence = props.cadence ?? props.save?.cadence ?? "monthly";
  const rows = planImport(props.ledger, props.statement);
  const latest = props.ledger.snapshots[props.ledger.snapshots.length - 1];
  const needsMoneyQuestion = rows.some((row) => row.detected === "Held" || row.detected === "Reappeared");
  const built = build(rows, answers, needsMoneyQuestion ? moneyMoved : "no", props.shares);
  const hasErrors = Object.keys(built.errors).length > 0;
  const result = hasErrors
    ? null
    : applyImport(props.ledger, props.statement, props.date, built.commands, "preview", cadence);

  function update(isin: string, patch: Partial<Answer>): void {
    setAnswers((current) => ({ ...current, [isin]: { ...(current[isin] ?? BLANK), ...patch } }));
  }

  /** What is sent to be recorded: the statement, the answers and the sheet it is kept with. */
  function requestFor(commands: typeof built.commands): RecordRequest {
    const { shares } = props;
    const source = shares === undefined ? props.source : shares.source(settleShares(shares, commands, answers).settled);
    return {
      date: props.date,
      statement: props.statement,
      commands,
      ...(source === undefined || source === null ? {} : { source }),
    };
  }

  function settle(answer: RecordResult | CheckResult): void {
    switch (answer.status) {
      case "recorded":
        props.onRecord(answer.ledger);
        return;
      // This command is over: what is sent next is a new save with an id of its own.
      case "stale":
      case "rejected":
      case "damaged":
      case "not-recorded":
        setSent(null);
        setSaving({ name: "answered", answer });
        return;
      case "not-saved":
      case "saved-not-reloaded":
      case "unknown":
      case "cannot-tell":
        setSaving({ name: "answered", answer });
        return;
    }
  }

  async function saveToGoogle(save: RemoteSave, commands: typeof built.commands): Promise<void> {
    if (inFlight.current || locked) return;
    inFlight.current = true;
    const id = sent?.commandId ?? save.newCommandId();
    setSent({ commandId: id, workbookId: props.workbookId });
    setSaving({ name: "saving" });
    try {
      settle(await save.record(requestFor(commands), id, props.ledger.revision));
    } catch {
      setSaving({ name: "answered", answer: { status: "unknown", message: saveText.statement.lost } });
    } finally {
      inFlight.current = false;
    }
  }

  function checkSave(): void {
    if (sent === null) return;
    setSaving({ name: "saving", checking: true });
    void check(saveText.statement.notChecked, settle);
  }

  /** Saves commands that have already been validated into a recordable result. */
  function submit(commands: typeof built.commands, state: LedgerState): void {
    if (props.onReview !== undefined) {
      props.onReview(requestFor(commands), state);
      return;
    }
    if (props.save !== undefined) {
      void saveToGoogle(props.save, commands);
      return;
    }
    const final = applyImport(props.ledger, props.statement, props.date, commands, props.createRevision(), cadence);
    if (final.ok) props.onRecord(final.state);
  }

  function record(): void {
    if (locked || inFlight.current) return;
    setAttempted(true);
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
    if (props.onReview !== undefined || !needsMoneyQuestion || !rows.every((row) => row.detected === "Held"))
      return null;
    const none = build(rows, {}, "no");
    if (Object.keys(none.errors).length > 0) return null;
    const preview = applyImport(props.ledger, props.statement, props.date, none.commands, "preview", cadence);
    return preview.ok ? { commands: none.commands, state: preview.state } : null;
  }, [props.ledger, props.statement, props.date, props.onReview, cadence, needsMoneyQuestion, rows]);
  const quickOffered = quick !== null && moneyMoved === "";
  // The one question of a routine day gives its place to the longer one, as a step.
  const head = useRef<HTMLDivElement>(null);
  const place = quickOffered ? "1" : "2";
  useImportStep(head, place, ":scope > :is(.quick-decision, .choice)");
  useHeightGlide(head, place, Infinity, ["--time-notice", "--ease-morph"]);

  function recordNothingMoved(): void {
    if (quick === null || locked || inFlight.current) return;
    setMoneyMoved("no");
    submit(quick.commands, quick.state);
  }

  function chooseMoneyMoved(): void {
    setMoneyMoved("yes");
    // The money fields mount on the render this answer causes, so focus waits for it.
    focusAfterRender(() => questions.current?.querySelector<HTMLInputElement>(".fund-question input[type=text]"));
  }

  /** Where the portfolio stands before this statement, from the same metrics Month by month uses. */
  const before = useMemo(
    () => (props.ledger.snapshots.length === 0 ? undefined : computeMetrics(props.ledger).at(-1)),
    [props.ledger],
  );
  /** And as it would stand once these answers are recorded; only known when every fund is answered and the result is valid. */
  const afterState = result?.ok === true ? result.state : quickOffered ? quick.state : undefined;
  const after = afterState === undefined ? undefined : computeMetrics(afterState).at(-1);
  const outlook = props.save?.outlook;
  const changed = outlook === undefined || afterState === undefined ? undefined : outlook.after(afterState);
  /** A correction the later statements cannot follow is never sent. */
  const blocked = changed?.ok === false;
  /** What stays as the last statement listed it, once the answers say which funds money moved for. */
  const recordable = result?.ok === true ? built.commands : quickOffered ? quick.commands : null;
  const kept =
    props.shares === undefined || recordable === null ? {} : settleShares(props.shares, recordable, answers).kept;
  const unanswered = Object.keys(built.errors).length;
  const answered = Math.max(0, rows.length - unanswered);

  return (
    <section ref={questions} class="questions" aria-labelledby={`${prefix}-questions-heading`}>
      <div class="questions-head" ref={head}>
        <h4 id={`${prefix}-questions-heading`} tabIndex={-1}>
          {latest === undefined ? "Starting balances" : "Money in and out"}
        </h4>
        {latest === undefined ? (
          <p id={`${prefix}-opening-help`}>
            For each fund, enter money paid in minus money received as of {formatDateLong(props.date)}. This is separate
            from market value.
          </p>
        ) : (
          <p>Since {formatDateLong(latest.date)}, count money paid in or received. Exclude price changes.</p>
        )}

        {quickOffered && latest !== undefined && (
          <div class="quick-decision" role="group" aria-labelledby={`${prefix}-quick-question`}>
            <p id={`${prefix}-quick-question`} class="quick-question">
              Did money go in or out since {formatDateLong(latest.date)}?
            </p>
            <PendingButton
              level="primary"
              busy={saving.name === "saving"}
              label="No money moved, save"
              busyLabel={savingLabel}
              onClick={recordNothingMoved}
              disabled={locked || stale || blocked}
            />
            <Button onClick={chooseMoneyMoved} disabled={locked}>
              Yes, money went in or out
            </Button>
            <p class="hint">Same funds as your last statement, so there is nothing else to answer.</p>
          </div>
        )}

        {needsMoneyQuestion && !quickOffered && (
          <fieldset class="choice" disabled={locked} aria-invalid={attempted && moneyMoved === "" ? "true" : undefined}>
            <legend>Did money go in or out?</legend>
            <div class="radio-pair">
              <RadioChoices
                name={`${prefix}-money-moved`}
                value={moneyMoved}
                choices={MONEY_MOVED_CHOICES}
                onChoose={setMoneyMoved}
              />
            </div>
            <Disclosure
              summary="What counts as money in or out"
              description="Extra investments, partial sales, distributions, switches."
            >
              <p class="hint">
                Include extra investments, partial sales, cash distributions and switches. New funds and full sales are
                reviewed separately below. For a switch, record money received from the old fund and money added to the
                new one.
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
        {rows.map((row) => {
          const answer = answers[row.isin] ?? BLANK;
          const error = built.errors[row.isin];
          const showMoney = moneyMoved === "yes" && (row.detected === "Held" || row.detected === "Reappeared");
          return (
            <FundQuestion
              key={row.isin}
              row={row}
              answer={answer}
              error={error}
              showMoney={showMoney}
              attempted={attempted}
              locked={locked}
              prefix={prefix}
              shares={props.shares}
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

        <Presence show={Object.keys(kept).length > 0}>
          <KeptShares rows={rows} kept={kept} />
        </Presence>
        <ShowWhen value={result?.ok === true && result}>
          {(result) => <CashSummary result={result} rows={rows} prefix={prefix} date={props.date} />}
        </ShowWhen>

        <ShowWhen value={hasErrors && attempted}>
          <LiveStatus class="field-error" urgent>
            Some questions above still need an answer.
          </LiveStatus>
        </ShowWhen>
        <LiveStatus as="div" busy={saving.name === "saving"} class="status">
          {saving.name === "saving" && (
            <p>
              {saving.checking === true ? "Checking your spreadsheet without writing…" : "Saving to your spreadsheet…"}
            </p>
          )}
        </LiveStatus>
        <SaveOutcome
          level={4}
          outcome={saving.name === "answered" ? explain(saving.answer) : null}
          check={props.save === undefined ? undefined : { onCheck: checkSave }}
        />
      </div>
      <aside class="questions-rail" aria-labelledby={`${prefix}-rail-heading`}>
        <h4 id={`${prefix}-rail-heading`}>{props.onReview === undefined ? "Ready to save?" : "Ready to continue?"}</h4>
        <p class="rail-date">{formatDateLong(props.date)}</p>
        <ShowWhen value={rows.length > 0 && !quickOffered}>
          <progress class="rail-progress" value={answered} max={rows.length} aria-label="Funds answered">
            {answered} of {rows.length}
          </progress>
        </ShowWhen>
        <LiveStatus class="rail-status" quietAtFirst>
          {quickOffered
            ? "Same funds as your last statement. Nothing else to answer."
            : result?.ok === true
              ? "Every fund is answered. Ready to continue."
              : rows.length === 0
                ? "No funds to answer."
                : `${String(answered)} of ${countOf(rows.length, "fund")} answered.`}
        </LiveStatus>
        <dl class="facts stacked">
          <div>
            <dt>Net invested before</dt>
            <dd>
              <Amount cents={before?.invested ?? null} />
            </dd>
          </div>
          <div>
            <dt>Net invested after</dt>
            <dd>
              {after === undefined ? <span class="rail-waiting">Pending</span> : <Amount cents={after.invested} />}
            </dd>
          </div>
        </dl>
        {outlook !== undefined && changed !== undefined && (
          <ChangeOutlook current={outlook.current} changed={changed} />
        )}
        <ShowWhen value={!quickOffered} class="rail-action">
          <PendingButton
            level="primary"
            busy={saving.name === "saving"}
            label={props.onReview === undefined ? "Confirm and record" : "Keep these answers and continue"}
            busyLabel={savingLabel}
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
  );
}
