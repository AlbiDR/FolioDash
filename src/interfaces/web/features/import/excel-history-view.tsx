import { saveText } from "../../presentation/save-text";
import { todayOnDevice } from "../../presentation/date-field";
import { type SentSave, useSaveCheck } from "../../presentation/use-save-check";
import { ShowWhen } from "../../shared/ui/show-when";
import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import {
  EXCEL_HISTORY_LIMITS,
  historyRows,
  inDateOrder,
  planExcelHistory,
  prepareExcelHistory,
  type ExcelHistoryEntry,
  type ExcelHistoryReview,
} from "../../../../applications/import/excel-history";
import { useImportStep } from "./steps/use-import-step";
import { runHistory, type HistoryStatement } from "../../../../applications/import/history-import";
import type { ImportPreparer, RecordResult, RemoteSave } from "../../../../applications/import/import-model";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { applyImport } from "../../../../core/statements/import-plan";
import { CashQuestions } from "./cash-questions";
import type { CashReviewDraft } from "./cash-answers";
import { ExcelConfirmStage } from "./excel-confirm-stage";
import { ExcelDatesStep } from "./excel-dates-step";
import type { DatedEntry, Failure, Stage } from "./excel-history-types";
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

const STEP: Readonly<Record<Stage, Step>> = { dates: 2, questions: 2, confirm: 2, saving: 3, stopped: 3, done: 4 };

export function ExcelHistoryView(props: {
  readonly review: ExcelHistoryReview;
  /** Reads a file chosen in the place of one that cannot be used. */
  readonly prepare?: ImportPreparer;
  /** Funds the history knows by name, by the ISIN the bank lists them under. */
  readonly listed?: Readonly<Record<string, string>>;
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
  const round = useRef(0);
  const { run: readOnce, busy: reading } = usePendingAction();
  const [stage, setStage] = useState<Stage>("dates");
  const [ordered, setOrdered] = useState<readonly DatedEntry[]>([]);
  const [base, setBase] = useState(props.ledger);
  const [preview, setPreview] = useState(props.ledger);
  const [statements, setStatements] = useState<readonly HistoryStatement[]>([]);
  const [reviewIndex, setReviewIndex] = useState(0);
  const drafts = useRef<Record<string, CashReviewDraft>>({});
  const [saved, setSaved] = useState(0);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [message, setMessage] = useState("");
  /** The save that stopped the import, as it was sent. */
  const [sent, setSent] = useState<SentSave | null>(null);
  const { checking, check } = useSaveCheck({ save: props.save, workbookId: props.workbookId, sent });
  // One save run at a time: a second press while one runs does nothing, and the guard always ends.
  const { run: saveOnce } = usePendingAction();
  const heading = useStageFocus<HTMLHeadingElement>(`${stage} ${String(reviewIndex)}`);
  const cadence = props.save?.cadence ?? "monthly";
  const sheet = useRef<HTMLElement>(null);
  // The dates, then each statement's questions, then the summary, which stays while it is saved. A part that says the same
  // in the next stage stays where it is.
  const question = String(reviewIndex).padStart(4, "0");
  const place = stage === "dates" ? "1" : stage === "questions" ? `2 ${question}` : "3";
  useImportStep(sheet, place, ":scope > *");
  const rows = historyRows(entries, props.ledger, cadence, todayOnDevice());
  const plan = planExcelHistory(rows);
  const locked = stage !== "dates" && stage !== "done";

  // Before the new step is drawn: told after, the sheet showed it at full size for one frame and then went back to glide.
  useLayoutEffect(() => {
    props.onPlace?.({ step: STEP[stage], stage: `${stage} ${String(reviewIndex)}` });
  }, [stage, reviewIndex, props.onPlace]);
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

  function begin(): void {
    if (!plan.ok) return;
    setOrdered(plan.entries);
    setBase(props.ledger);
    setPreview(props.ledger);
    setStatements([]);
    drafts.current = {};
    setReviewIndex(0);
    setSaved(0);
    setMessage("");
    setStage("questions");
  }

  function previous(): void {
    const index = stage === "confirm" ? ordered.length - 1 : reviewIndex - 1;
    let state = base;
    for (const statement of statements.slice(0, index)) {
      const applied = applyImport(
        state,
        statement.statement,
        statement.date,
        statement.commands,
        statement.commandId,
        cadence,
      );
      if (!applied.ok) return;
      state = applied.state;
    }
    setPreview(state);
    setReviewIndex(index);
    setStage("questions");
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
      await runHistory<Failure>(
        async (statement, revision) => {
          let outcome: RecordResult;
          try {
            outcome = await save.record(statement, statement.commandId, revision);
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

  const current = ordered[reviewIndex];
  const uncertain = failure !== null && isUncertainSave(failure);
  const back = <Button onClick={previous}>Previous statement (keep answers)</Button>;
  const leave = (
    <Button
      level={stage === "done" ? "secondary" : "quiet"}
      onClick={() => {
        setStage("dates");
        setMessage(saveText.excelImport.returnedToSelection);
      }}
    >
      {stage === "done" ? "Import more statements" : "Return to statement selection (reset answers)"}
    </Button>
  );
  return (
    <section ref={sheet} class="review" aria-labelledby="excel-history-heading">
      <h3 id="excel-history-heading" ref={heading} tabIndex={-1}>
        {stage === "dates"
          ? "Your history"
          : stage === "questions"
            ? `Review statement ${String(reviewIndex + 1)} of ${String(ordered.length)}`
            : stage === "done"
              ? "Your history is ready"
              : "Review and save your history"}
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
      {stage === "dates" && props.review.problems.length === 0 && (
        <ExcelDatesStep
          rows={rows}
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
      {stage === "questions" && current?.sheet.outcome.ok && (
        <>
          <p class="hint">
            {current.fileName} / {current.sheet.name}. Statement date: {formatDateLong(current.date)}. {reviewIndex}{" "}
            reviewed; nothing saved yet.
          </p>
          {current.sheet.outcome.statement.adjustments.length > 0 && (
            <InlineDisclosure summary="Checked readings from this sheet">
              <IssueList
                items={current.sheet.outcome.statement.adjustments.map((item) => ({
                  message: item.message,
                  cells: item.cell === null ? [] : [item.cell],
                }))}
              />
            </InlineDisclosure>
          )}
          <CashQuestions
            key={current.id}
            statement={current.sheet.outcome.statement}
            date={current.date}
            ledger={preview}
            cadence={cadence}
            createRevision={() => crypto.randomUUID()}
            source={{ sheetName: current.sheet.name, sheet: current.sheet.raw }}
            listed={{
              ...props.listed,
              ...Object.fromEntries(
                statements
                  .slice(0, reviewIndex)
                  .flatMap(({ commands }) =>
                    commands.flatMap(({ isin, listedAs }) => (listedAs === undefined ? [] : [[listedAs, isin]])),
                  ),
              ),
            }}
            onRecord={() => undefined}
            workbookId={props.workbookId}
            {...(drafts.current[current.id] === undefined ? {} : { initialDraft: drafts.current[current.id] })}
            onDraft={(draft) => {
              drafts.current[current.id] = draft;
            }}
            onReview={(request, next) => {
              setStatements((previous) => [
                ...previous.slice(0, reviewIndex),
                { ...request, commandId: crypto.randomUUID() },
              ]);
              setPreview(next);
              setReviewIndex(reviewIndex + 1);
              if (reviewIndex + 1 === ordered.length) setStage("confirm");
            }}
          />
        </>
      )}
      {(stage === "confirm" || stage === "saving" || stage === "stopped" || stage === "done") && (
        <ExcelConfirmStage
          stage={stage}
          statements={statements}
          saved={saved}
          save={props.save}
          saveRemaining={saveRemaining}
          failure={failure}
          checking={checking}
          check={checkStopped}
          after={stage === "confirm" ? back : stage === "done" ? leave : null}
        />
      )}
      {stage === "questions" && reviewIndex > 0 && <div class="step-actions">{back}</div>}
      {stage !== "dates" && stage !== "saving" && stage !== "done" && !uncertain && leave}
    </section>
  );
}
