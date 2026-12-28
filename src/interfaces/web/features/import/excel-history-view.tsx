import { saveText } from "../../presentation/save-text";
import { todayOnDevice } from "../../presentation/date-field";
import { type SentSave, useSaveCheck } from "../../presentation/use-save-check";
import { countOf } from "../../presentation/count-text";
import { ShowWhen } from "../../shared/ui/show-when";
import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  EXCEL_HISTORY_LIMITS,
  historyRows,
  inDateOrder,
  nextRound,
  planExcelHistory,
  prepareExcelHistory,
  type ExcelHistoryEntry,
  type ExcelHistoryReview,
} from "../../../../applications/import/excel-history";
import { useImportStep } from "./steps/use-import-step";
import { runHistory } from "../../../../applications/import/history-import";
import {
  type HistoryStep,
  type NetChange,
  type ReviewedStatement,
  planHistorySteps,
} from "../../../../applications/import/history-steps";
import type { ImportDraft, ImportDrafts } from "../../../../applications/import/import-draft";
import type {
  ImportPreparer,
  ManualSheetBuilder,
  RecordResult,
  RemoteSave,
} from "../../../../applications/import/import-model";
import { stillToAdd } from "../../../../applications/import/typed-month";
import { missingMonths } from "../../../../applications/import/missing-months";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { EMPTY_DRAFT, type MoneyDraft } from "./money/money-draft";
import { type StatementMoney } from "./money/money-plan";
import { withoutShares } from "./money/found-money";
import { MoneyPage } from "./money/money-page";
import type { StatementUnits } from "../../../../core/portfolio/share-price";
import { ExcelConfirmStage } from "./excel-confirm-stage";
import { ExcelDatesStep } from "./excel-dates-step";
import type { DatedEntry, Failure, Stage, Typing } from "./excel-history-types";
import { TypeMonth } from "./history/type-month";
import { withIsin } from "./history/typed-entry";
import { useKeptDraft } from "./history/use-kept-draft";
import type { Step, StepPlace } from "./steps/step-trail";
import { useLeaveGuard } from "../../shared/hooks/use-leave-guard";
import { useStageFocus } from "../../shared/hooks/use-stage-focus";
import { Notice } from "../../shared/controls/notice";
import { LiveStatus } from "../../shared/controls/live-status";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { IssueList } from "../../shared/controls/issue-list";
import { formatDateLong } from "../../../../core/values/iso-date";
import { fileBytesLater } from "../../shared/controls/file-picker";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { Button } from "../../shared/controls/actions/button";

const STEP: Readonly<Record<Stage, Step>> = { dates: 1, questions: 2, confirm: 3, saving: 4, stopped: 4, done: 5 };

const NO_UNITS: readonly StatementUnits[] = [];

export function ExcelHistoryView(props: {
  readonly review: ExcelHistoryReview;
  /** Reads a file chosen in the place of one that cannot be used. */
  readonly prepare?: ImportPreparer;
  /** Lays a typed month out as the bank's own sheet. Without it no month can be typed here. */
  readonly buildSheet?: ManualSheetBuilder;
  /** Keeps the list and the answers on this device until they are saved. */
  readonly drafts?: ImportDrafts;
  /** What the person had said of this list before they left it. */
  readonly resumed?: Pick<ImportDraft, "answers" | "asking"> | undefined;
  /** The form for a month is what this opens on. */
  readonly typing?: Typing | undefined;
  /** The shares of the statements already saved, and the ISIN a bank file lists a fund typed by name under. */
  readonly units?: readonly StatementUnits[];
  readonly ledger: LedgerState;
  readonly save?: RemoteSave;
  /** The spreadsheet connected now. Each save keeps the one it was sent to, so a check never looks in another. */
  readonly workbookId: string | undefined;
  readonly onRecord: (ledger: LedgerState) => void;
  readonly onLock: (locked: boolean) => void;
  /** Tells the page which step this has reached, for the trail above it. */
  readonly onPlace?: (place: StepPlace) => void;
}): JSX.Element {
  const [entries, setEntries] = useState(props.review.entries);
  const [setAside, setSetAside] = useState(props.review.setAside);
  const round = useRef(nextRound(props.review.entries) - 1);
  const { run: readOnce, busy: reading } = usePendingAction();
  const [stage, setStage] = useState<Stage>("dates");
  const [typing, setTyping] = useState<Typing | null>(props.typing ?? null);
  const [ordered, setOrdered] = useState<readonly DatedEntry[]>([]);
  const [base, setBase] = useState(props.ledger);
  const [statements, setStatements] = useState<readonly HistoryStep[]>([]);
  const [changes, setChanges] = useState<readonly NetChange[]>([]);
  const [draft, setDraft] = useState<MoneyDraft>((props.resumed?.answers as MoneyDraft | undefined) ?? EMPTY_DRAFT);
  const [saved, setSaved] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [message, setMessage] = useState("");
  /** The save that stopped the import, as it was sent. */
  const [sent, setSent] = useState<SentSave | null>(null);
  const { checking, check } = useSaveCheck({ save: props.save, workbookId: props.workbookId, sent });
  // One save run at a time: a second press while one runs does nothing, and the guard always ends.
  const { run: saveOnce } = usePendingAction();
  /** What is on the sheet: the form for a month takes the place of the list. */
  const shown = typing === null ? stage : "typing";
  const heading = useStageFocus<HTMLHeadingElement>(shown);
  const cadence = props.save?.cadence ?? "monthly";
  const sheet = useRef<HTMLElement>(null);
  // The dates, then the money of all of them, then the summary, which stays while it is saved. A part that says the same in
  // the next stage stays where it is.
  const place = stage === "dates" ? (typing === null ? "1" : "1 typing") : stage === "questions" ? "2" : "3";
  useImportStep(sheet, place, ":scope > *");
  const money = useMemo(
    () =>
      ordered.flatMap(({ id, date, sheet: { name, raw, outcome } }) =>
        outcome.ok ? [{ id, date, statement: outcome.statement, source: { sheetName: name, sheet: raw } }] : [],
      ),
    [ordered],
  );
  const adjustments = money.flatMap(({ date, statement }) =>
    statement.adjustments.map(({ message: words, cell }) => ({
      message: `${formatDateLong(date)}: ${words}`,
      cells: cell === null ? [] : [cell],
    })),
  );
  const rows = historyRows(entries, props.ledger, cadence, todayOnDevice());
  const plan = planExcelHistory(rows);
  const known = props.ledger.snapshots.map(({ date }) => date);
  const gaps = missingMonths([...known, ...rows.flatMap((row) => (row.state === "ready" ? [row.date] : []))]).filter(
    // In this browser alone a statement can only come after the saved ones.
    (gap) => cadence !== "monthly" || gap.from > (known.at(-1) ?? ""),
  );
  const asked = stage === "questions" || stage === "confirm";
  const unfinished = useMemo(
    (): ImportDraft | null =>
      stage === "done" || entries.length === 0
        ? null
        : { entries, setAside, answers: draft, asking: stage !== "dates" },
    [entries, setAside, draft, stage],
  );
  const kept = useKeptDraft(props.drafts, props.workbookId, unfinished);
  // What is kept can be left at any time. A save under way, or one nobody can answer for yet, never can.
  const locked = stage === "saving" || stage === "stopped" || (asked && kept !== true);

  // Before the new step is drawn: told after, the sheet showed it at full size for one frame and then went back to glide.
  useLayoutEffect(() => {
    props.onPlace?.({ step: STEP[stage], stage: shown });
  }, [stage, shown, props.onPlace]);
  // Straight on to the money, where the person was when they left.
  useLayoutEffect(() => {
    if (props.resumed?.asking === true) begin();
  }, []);
  useLeaveGuard(locked, props.onLock);
  useEffect(() => {
    if (!locked) return;
    const navigate = (event: MouseEvent): void => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (anchor === null || anchor.getAttribute("href")?.startsWith("#") !== true) return;
      if (anchor.getAttribute("href") === "#main-content" || anchor.getAttribute("href") === window.location.hash)
        return;
      // Keep the reviewed selection and command receipts mounted during a financial save/recovery.
      event.preventDefault();
      event.stopPropagation();
      setMessage("Finish this import or use the return button below before leaving this screen.");
    };
    document.addEventListener("click", navigate, true);
    return () => {
      document.removeEventListener("click", navigate, true);
    };
  }, [locked]);

  function change(id: string, patch: Partial<ExcelHistoryEntry>): void {
    setEntries((current) => inDateOrder(current.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry))));
  }

  async function replaceFile(prepare: ImportPreparer, id: string, file: File): Promise<void> {
    setMessage("");
    round.current += 1;
    const next = await prepareExcelHistory([fileBytesLater(file)], prepare, round.current);
    const kept = entries.filter((entry) => entry.id !== id);
    if (next.problems.length > 0 || kept.length + next.entries.length > EXCEL_HISTORY_LIMITS.sheets) {
      setMessage(next.problems[0] ?? "This file holds more statements than can be added at once. Choose another file.");
      return;
    }
    setEntries(inDateOrder([...kept, ...next.entries]));
    setSetAside((current) => [...current.filter((item) => item.id !== id), ...next.setAside]);
    // The button that was pressed left with the file it replaced.
    heading.current?.focus({ preventScroll: true });
  }

  async function addFiles(prepare: ImportPreparer, files: readonly File[]): Promise<void> {
    setMessage("");
    round.current += 1;
    const next = await prepareExcelHistory(files.map(fileBytesLater), prepare, round.current);
    if (next.problems.length > 0 || entries.length + next.entries.length > EXCEL_HISTORY_LIMITS.sheets) {
      setMessage(
        next.problems[0] ?? "Up to 240 statements can be added at once. Save these first, then add the others.",
      );
      return;
    }
    setEntries((current) => inDateOrder([...current, ...next.entries]));
    setSetAside((current) => [...current, ...next.setAside]);
  }

  /** Puts a typed month in the list, for the one it changes or in the place of a file that cannot be used. */
  function addTyped(entry: ExcelHistoryEntry): void {
    const of = typing?.of;
    setEntries((current) => inDateOrder([...current.filter(({ id }) => id !== entry.id && id !== of), entry]));
    setTyping(null);
    setMessage("");
  }

  /** The answers stay as they are: each one knows the days it was given for. */
  function begin(): void {
    if (!plan.ok) return;
    setOrdered(plan.entries);
    setBase(props.ledger);
    setStatements([]);
    setSaved(0);
    setMessage("");
    setStage("questions");
  }

  /** Tries every save in this tab, oldest first, and goes on to the summary. Answers what stops it, or nothing. */
  function review(answered: readonly StatementMoney[]): readonly string[] {
    const reviewed = answered.flatMap(
      ({ saved: already, entry: { id, date, statement }, commands }): ReviewedStatement[] => {
        if (already) return [{ saved: true, commands }];
        const source = money.find((item) => item.id === id)?.source;
        return source === undefined
          ? []
          : [
              {
                saved: false,
                date,
                statement: withoutShares(statement),
                commands,
                source,
                commandId: crypto.randomUUID(),
              },
            ];
      },
    );
    const planned = planHistorySteps(base, reviewed, cadence);
    if (!planned.ok) return planned.messages;
    setStatements(planned.steps);
    setChanges(planned.changes);
    setStage("confirm");
    return [];
  }

  /** One statement as its own save: after the saved ones, or before the one that then counts from it. */
  function send(save: RemoteSave, step: HistoryStep, revision: string): Promise<RecordResult> {
    const { next, commandId, ...statement } = step;
    if (next === undefined) return save.record(step, commandId, revision);
    if (save.revise === undefined) throw new Error("This spreadsheet takes no statement before a saved one.");
    return save.revise({ kind: "insert", ...statement, next }, commandId, revision);
  }

  async function saveRemaining(save: RemoteSave): Promise<void> {
    await saveOnce(() => saveRemainingNow(save));
  }

  async function saveRemainingNow(save: RemoteSave): Promise<void> {
    if (props.ledger.revision !== base.revision) {
      setMessage(saveText.excelImport.changedBeforeSave);
      return;
    }
    setStage("saving");
    setMessage("");
    const { workbookId } = props;
    const remaining = statements.slice(saved);
    // What the answers so far have established, so an error outside a save cannot leave the screen without a stage.
    const known: {
      ledger: LedgerState;
      saved: number;
      stopped: { readonly failure: Failure; readonly sent: SentSave } | null;
    } = { ledger: base, saved, stopped: null };
    try {
      await runHistory<Failure, HistoryStep>(
        async (statement, revision) => {
          let outcome: RecordResult;
          try {
            outcome = await send(save, statement, revision);
          } catch {
            outcome = { status: "unknown", message: saveText.excelImport.lost };
          }
          if (outcome.status !== "recorded") {
            known.stopped = { failure: outcome, sent: { commandId: statement.commandId, workbookId } };
            return { ok: false, failure: outcome };
          }
          known.ledger = outcome.ledger;
          known.saved += 1;
          return { ok: true, ledger: outcome.ledger };
        },
        base,
        remaining,
        () => {
          setSaved(known.saved);
        },
      );
      props.onRecord(known.ledger);
    } catch {
      // Every save that was sent has its answer in `known`, and one that threw is there as unknown. The error came from
      // elsewhere, so it changes nothing about what the spreadsheet holds.
    }
    setBase(known.ledger);
    setSaved(known.saved);
    setFailure(known.stopped?.failure ?? null);
    setSent(known.stopped?.sent ?? null);
    setStage(known.saved === statements.length ? "done" : "stopped");
  }

  function checkStopped(): void {
    setMessage("Checking your spreadsheet without writing…");
    void check(saveText.excelImport.notChecked, (outcome) => {
      if (outcome.status === "recorded") {
        setBase(outcome.ledger);
        props.onRecord(outcome.ledger);
        setSaved(saved + 1);
        setFailure(null);
        setStage(saved + 1 === statements.length ? "done" : "stopped");
        setMessage(saveText.excelImport.checked(outcome));
      } else if (outcome.status === "not-recorded") {
        setFailure({
          status: "not-saved",
          message: saveText.excelImport.checked(outcome),
        });
        setMessage("");
      } else if (outcome.status === "saved-not-reloaded") {
        setFailure({ status: "saved-not-reloaded" });
        setMessage("");
      } else setMessage(outcome.message);
    });
  }

  const uncertain = failure !== null && isUncertainSave(failure);
  const back = (
    <Button
      onClick={() => {
        setStage("questions");
      }}
    >
      No, go back
    </Button>
  );
  const leave = (
    <Button
      level={stage === "stopped" ? "quiet" : "secondary"}
      onClick={() => {
        if (stage === "done") {
          setEntries([]);
          setSetAside([]);
          setDraft(EMPTY_DRAFT);
        }
        // What is saved by now is not offered again.
        else setEntries((current) => stillToAdd(current, props.ledger));
        setStage("dates");
        setMessage("");
      }}
    >
      {stage === "done" ? "Add more statements" : "Back to the list"}
    </Button>
  );
  return (
    <section ref={sheet} class="review" aria-labelledby="excel-history-heading">
      <h3 id="excel-history-heading" ref={heading} tabIndex={-1}>
        {stage === "dates"
          ? typing !== null
            ? "Type a month"
            : entries.length + setAside.length === 0
              ? "Add your history"
              : "Your history"
          : stage === "questions"
            ? "Money in and out"
            : stage === "done"
              ? "Your history is saved"
              : stage === "confirm"
                ? "Is this right?"
                : "Saving your history"}
      </h3>
      <ShowWhen value={message}>
        <Notice tone="info">
          <p>{message}</p>
        </Notice>
      </ShowWhen>
      <ShowWhen value={props.review.problems}>
        {(problems) => (
          <Notice tone="error" level={4} title="These files cannot be read together">
            <IssueList items={problems} />
          </Notice>
        )}
      </ShowWhen>
      <LiveStatus as="div" class="status" busy={checking}>
        {checking && <p>Checking the interrupted save. Nothing more is being written.</p>}
      </LiveStatus>
      <ShowWhen value={kept === false && props.drafts !== undefined && unfinished !== null}>
        <Notice tone="info">
          <p>This device cannot keep this import for later. Finish it before you close FolioDash.</p>
        </Notice>
      </ShowWhen>
      {stage === "dates" && typing !== null && props.buildSheet !== undefined && (
        <TypeMonth
          ledger={props.ledger}
          cadence={cadence}
          entries={entries}
          editing={entries.find((entry) => entry.id === typing.of && entry.typed !== undefined)}
          day={typing.day}
          buildSheet={props.buildSheet}
          onAdd={addTyped}
          onCancel={() => {
            setTyping(null);
          }}
        />
      )}
      {stage === "dates" && typing === null && (
        <ExcelDatesStep
          rows={rows}
          gaps={gaps}
          onFiles={
            props.prepare === undefined
              ? undefined
              : (files) => {
                  const { prepare } = props;
                  if (prepare !== undefined) void readOnce(() => addFiles(prepare, files));
                }
          }
          onType={props.buildSheet === undefined ? undefined : setTyping}
          setAside={setAside}
          change={change}
          plan={plan}
          reading={reading}
          onReplace={
            props.prepare === undefined
              ? undefined
              : (id, file) => {
                  const { prepare } = props;
                  if (prepare !== undefined) void readOnce(() => replaceFile(prepare, id, file));
                }
          }
          begin={begin}
        />
      )}
      {stage === "questions" && (
        <>
          <p class="hint">
            {countOf(money.length, "statement")}, nothing saved yet. FolioDash compares the share counts in your files
            and asks only what they do not say.
          </p>
          {adjustments.length > 0 && (
            <InlineDisclosure summary="Figures FolioDash had to interpret">
              <IssueList items={adjustments} />
            </InlineDisclosure>
          )}
          <MoneyPage
            ledger={base}
            saved={props.units ?? NO_UNITS}
            entries={money}
            draft={draft}
            onDraft={setDraft}
            onTypedIsin={(fund, isin) => {
              const { buildSheet } = props;
              if (buildSheet === undefined) return;
              setEntries((current) => withIsin(current, fund, isin, buildSheet));
              setOrdered((current) => withIsin(current, fund, isin, buildSheet));
            }}
            onContinue={review}
            back={leave}
          />
        </>
      )}
      {(stage === "confirm" || stage === "saving" || stage === "stopped" || stage === "done") && (
        <ExcelConfirmStage
          stage={stage}
          statements={statements}
          changes={changes}
          saved={saved}
          save={props.save}
          saveRemaining={saveRemaining}
          failure={failure}
          checking={checking}
          check={checkStopped}
          after={stage === "confirm" ? back : stage === "done" ? leave : null}
        />
      )}
      {stage === "stopped" && !uncertain && leave}
    </section>
  );
}
