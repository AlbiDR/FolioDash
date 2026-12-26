import { useReportedLock } from "../../shared/hooks/use-reported-lock";
import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type {
  ImportPreparer,
  RecordRequest,
  RecordResult,
  RemoteSave,
  ReviewStatement,
} from "../../../../applications/import/import-model";
import type { StatementSource } from "../../../../applications/ledger/ledger-service";
import type { FundCommand } from "../../../../core/statements/import-plan";
import { useImportStep } from "./steps/use-import-step";
import { prepareBackfill } from "../../../../core/statements/backfill";
import { formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import { EMPTY_LEDGER, type LedgerState, violatesMonthlyStatementOrder } from "../../../../core/portfolio/ledger";
import { computeMetrics } from "../../../../core/portfolio/metrics";
import { CashQuestions } from "./cash-questions";
import type { CashReviewDraft } from "./cash-answers";
import { prepareManualStatement, type ManualRow } from "./manual/manual-statement";
import type { DraftRow, Stage } from "./backfill-types";
import type { Step, StepPlace } from "./steps/step-trail";
import { fileBytesLater } from "../../shared/controls/file-picker";
import { BackfillDone } from "./backfill-done";
import { BackfillMore } from "./backfill-more";
import { BackfillPreview } from "./backfill-preview";
import { BackfillValuesForm } from "./backfill-values-form";
import { CheckSaveButton } from "../../shared/controls/check-save-button";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { useStageFocus } from "../../shared/hooks/use-stage-focus";
import { ShowWhen } from "../../shared/ui/show-when";
import { saveText } from "../../presentation/save-text";
import { useSaveCheck } from "../../presentation/use-save-check";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import { Notice } from "../../shared/controls/notice";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";

const STEP: Readonly<Record<Stage, Step>> = {
  values: 1,
  opening: 2,
  more: 2,
  boundary: 2,
  preview: 2,
  restart: 2,
  saving: 3,
  unknown: 3,
  done: 4,
};

/** The stages in the order they come for each earlier statement: the question whether there is another opens the next one. */
const ORDER: readonly Stage[] = [
  "more",
  "values",
  "opening",
  "boundary",
  "preview",
  "saving",
  "unknown",
  "restart",
  "done",
];
/** Where a stage lies on the way, as text that sorts in that order. */
const placeOf = (statements: number, stage: Stage): string =>
  `${String(statements).padStart(4, "0")} ${String(ORDER.indexOf(stage))}`;

/** Steps whose answers exist only on this screen; a save in progress is held by `onLock` instead. */
const UNSAVED_STAGES: ReadonlySet<Stage> = new Set(["opening", "more", "boundary", "preview"]);

/** Guided review of an earlier manual statement and the former opening month. */
export function BackfillEntry(props: {
  readonly ledger: LedgerState;
  readonly workbookId: string;
  readonly save: RemoteSave;
  readonly prepare: ImportPreparer;
  readonly onRecord: (next: LedgerState) => void;
  readonly onLock: (locked: boolean) => void;
  /** Whether values entered here would be lost by leaving now. */
  readonly onUnsaved?: (unsaved: boolean) => void;
  /** Tells the page which step this has reached, for the trail above it. */
  readonly onPlace?: (place: StepPlace) => void;
}): JSX.Element {
  const [original, setOriginal] = useState(() => props.ledger);
  const [originalWorkbookId, setOriginalWorkbookId] = useState(() => props.workbookId);
  const first = original.snapshots[0];
  const [rows, setRows] = useState<readonly DraftRow[]>([{ id: 1, name: "", isin: "", amount: "" }]);
  const [date, setDate] = useState("");
  const [stage, setStage] = useState<Stage>("values");
  const phase = useStageFocus<HTMLDivElement>(stage);
  const focusAfterRender = useFocusAfterRender();
  const [problem, setProblem] = useState("");
  const [early, setEarly] = useState<readonly RecordRequest[]>([]);
  const [earlyLedger, setEarlyLedger] = useState<LedgerState>(EMPTY_LEDGER);
  const [mode, setMode] = useState<"manual" | "file">("manual");
  const [fileStatement, setFileStatement] = useState<{ statement: ReviewStatement; source: StatementSource } | null>(
    null,
  );
  const [reading, setReading] = useState(false);
  const [boundary, setBoundary] = useState<readonly FundCommand[]>([]);
  const [boundaryDraft, setBoundaryDraft] = useState<CashReviewDraft | null>(null);
  const [candidate, setCandidate] = useState<LedgerState | null>(null);
  const [commandId, setCommandId] = useState<string | null>(null);
  // One write at a time, whether it adds the earlier months or takes them back.
  const { busy: writing, run } = usePendingAction();
  // Both writes are refused unless they reach the workbook the review started from, so that is where they were sent.
  const { check } = useSaveCheck({
    save: props.save,
    workbookId: props.workbookId,
    sent: commandId === null ? null : { commandId, workbookId: originalWorkbookId },
  });
  const [operation, setOperation] = useState<"save" | "restore">("save");
  const [savedRevision, setSavedRevision] = useState<string | null>(null);
  const [undone, setUndone] = useState(false);
  const priorMetrics = computeMetrics(original);
  const candidateMetrics = candidate === null ? [] : computeMetrics(candidate);
  const chosen = parseIsoDate(date);
  useReportedLock(
    UNSAVED_STAGES.has(stage) ||
      (stage === "values" &&
        (fileStatement !== null || rows.some((row) => `${row.name}${row.isin}${row.amount}`.trim() !== ""))),
    props.onUnsaved,
  );
  // Before the new step is drawn: told after, the sheet showed it at full size for one frame and then went back to glide.
  useLayoutEffect(() => {
    props.onPlace?.({ step: STEP[stage], stage });
  }, [stage, props.onPlace]);
  const entry = useRef<HTMLElement>(null);
  useImportStep(entry, placeOf(early.length, stage), ":scope > .backfill-phase");
  const manual = prepareManualStatement(rows);
  const selectedStatement = mode === "file" ? fileStatement?.statement : manual.ok ? manual.statement : undefined;
  const boundaryStatement: ReviewStatement | null =
    first === undefined
      ? null
      : {
          funds: original.funds.flatMap((fund) => {
            const holding = first.holdings[fund.isin];
            return holding?.status === "active"
              ? [{ isin: fund.isin, name: fund.name, marketValue: holding.value }]
              : [];
          }),
          fundsSubtotal: first.fundsSubtotal,
          total: null,
          categories: [],
          adjustments: [],
        };
  function update(id: number, field: keyof ManualRow, value: string): void {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
  }
  async function chooseFile(file: File): Promise<void> {
    setReading(true);
    setFileStatement(null);
    setProblem("");
    try {
      const result = await props.prepare(fileBytesLater(file));
      if (result.status !== "reviewed" || result.sheets.length !== 1) {
        setProblem("Choose a workbook containing exactly one supported statement.");
        return;
      }
      const sheet = result.sheets[0];
      if (sheet === undefined || !sheet.outcome.ok) {
        setProblem("The bank statement could not be read. Choose a supported, complete export.");
        return;
      }
      setFileStatement({ statement: sheet.outcome.statement, source: { sheetName: sheet.name, sheet: sheet.raw } });
      setDate(sheet.dateCandidate ?? result.dateCandidate?.date ?? "");
    } catch {
      setProblem("The bank statement could not be read.");
    } finally {
      setReading(false);
    }
  }
  function nextValues(event: Event): void {
    event.preventDefault();
    if (chosen === null || first === undefined || violatesMonthlyStatementOrder(first.date, chosen)) {
      setProblem("Choose a month before your earliest saved statement.");
      return;
    }
    const last = earlyLedger.snapshots.at(-1);
    if (last !== undefined && violatesMonthlyStatementOrder(chosen, last.date)) {
      setProblem("Enter earlier statements in chronological order, one per month.");
      return;
    }
    if (mode === "manual" && (!manual.ok || rows.length === 0)) {
      setProblem(manual.ok ? "Add at least one fund." : manual.errors.join(" "));
      return;
    }
    if (mode === "file" && fileStatement === null) {
      setProblem("Choose a bank statement first.");
      return;
    }
    setProblem("");
    setStage("opening");
  }
  function finishReview(request: RecordRequest): void {
    if (early.length === 0) return;
    const prepared = prepareBackfill(original, early, request.commands, "preview");
    if (!prepared.ok) {
      setProblem(prepared.message);
      return;
    }
    setBoundary(request.commands);
    setCandidate(prepared.ledger);
    setProblem("");
    setStage("preview");
  }
  /** `words` are the undo's when a check settles one. */
  function settle(
    result: RecordResult,
    words: typeof saveText.earlierHistory.text = saveText.earlierHistory.text,
  ): void {
    if (result.status === "recorded") {
      props.onRecord(result.ledger);
      props.onLock(false);
      setSavedRevision(operation === "save" ? result.ledger.revision : null);
      setUndone(operation === "restore");
      setStage("done");
      setProblem("");
    } else if (isUncertainSave(result)) {
      setStage("unknown");
      setProblem(words(result));
    } else {
      props.onLock(false);
      setStage(result.status === "stale" ? "restart" : "preview");
      setProblem(words(result));
    }
  }
  async function save(): Promise<void> {
    const backfill = props.save.backfill?.bind(props.save);
    if (early.length === 0 || backfill === undefined || stage !== "preview") return;
    await run(async () => {
      const id = commandId ?? props.save.newCommandId();
      setOperation("save");
      setCommandId(id);
      setProblem("");
      setStage("saving");
      props.onLock(true);
      try {
        settle(await backfill(early, boundary, id, original.revision, originalWorkbookId));
      } catch {
        setStage("unknown");
        setProblem(saveText.earlierHistory.lost);
      }
    });
  }
  function checkChange(): void {
    if (commandId === null) return;
    setStage("saving");
    void check(saveText.earlierHistory.notChecked, (result) => {
      if (result.status === "recorded" || result.status === "saved-not-reloaded") {
        settle(result, operation === "restore" ? saveText.earlierHistoryUndo.text : saveText.earlierHistory.text);
        return;
      }
      if (result.status === "not-recorded") {
        props.onLock(false);
        setCommandId(null);
        if (operation === "restore") {
          // The saved change is still what the spreadsheet holds. The way back is not offered again here: the person is
          // sent to Your data to look at the current history first.
          setSavedRevision(null);
          setStage("done");
          setProblem(saveText.earlierHistoryUndo.checked(result));
        } else {
          setStage("restart");
          setProblem(saveText.earlierHistory.checked(result));
        }
        return;
      }
      setStage("unknown");
      setProblem(result.message);
    });
  }
  async function recover(): Promise<void> {
    const recoverRevision = props.save.recoverRevision?.bind(props.save);
    if (savedRevision === null || recoverRevision === undefined) return;
    await run(async () => {
      props.onLock(true);
      const id = props.save.newCommandId();
      setOperation("restore");
      setCommandId(id);
      try {
        const result = await recoverRevision(original.revision, id, savedRevision, originalWorkbookId);
        if (result.status === "recorded") {
          props.onRecord(result.ledger);
          props.onLock(false);
          setProblem("");
          setSavedRevision(null);
          setUndone(true);
        } else if (isUncertainSave(result)) {
          setStage("unknown");
          setProblem(saveText.earlierHistoryUndo.text(result));
        } else {
          props.onLock(false);
          setProblem(saveText.earlierHistoryUndo.text(result));
        }
      } catch {
        setStage("unknown");
        setProblem(saveText.earlierHistoryUndo.lost);
      }
    });
  }
  return (
    <section ref={entry} class="manual-entry backfill-entry" aria-labelledby="backfill-heading">
      <h3 id="backfill-heading">Add an earlier statement</h3>
      <p class="hint">
        Enter the earlier values and review the money movements up to your first saved month. Nothing changes until you
        confirm.
      </p>
      <div class="backfill-phase" key={stage} ref={phase} tabIndex={-1}>
        {stage === "values" && (
          <BackfillValuesForm
            nextValues={nextValues}
            mode={mode}
            setMode={setMode}
            reading={reading}
            chooseFile={chooseFile}
            fileStatement={fileStatement}
            date={date}
            setDate={setDate}
            rows={rows}
            refused={problem !== ""}
            setRows={setRows}
            update={update}
            focusAfterRender={focusAfterRender}
          />
        )}
        {stage === "opening" && chosen !== null && selectedStatement !== undefined && (
          <>
            <Button
              level="quiet"
              onClick={() => {
                setStage("values");
              }}
            >
              Back to values
            </Button>
            <CashQuestions
              statement={selectedStatement}
              date={chosen}
              ledger={earlyLedger}
              createRevision={() => "preview"}
              workbookId={props.workbookId}
              onRecord={() => {}}
              {...(mode === "file" && fileStatement !== null ? { source: fileStatement.source } : {})}
              onReview={(request, ledger) => {
                setEarly((current) => [...current, request]);
                setEarlyLedger(ledger);
                setStage("more");
              }}
            />
          </>
        )}
        {stage === "more" && (
          <BackfillMore
            setRows={setRows}
            setDate={setDate}
            setFileStatement={setFileStatement}
            setBoundaryDraft={setBoundaryDraft}
            setStage={setStage}
          />
        )}
        {stage === "boundary" && first !== undefined && boundaryStatement !== null && (
          <>
            <Button
              level="quiet"
              onClick={() => {
                setStage("more");
              }}
            >
              Back to earlier months
            </Button>
            <p class="hint">Now review what happened between the earlier statement and {formatDateLong(first.date)}.</p>
            <CashQuestions
              statement={boundaryStatement}
              date={first.date}
              ledger={earlyLedger}
              createRevision={() => "preview"}
              workbookId={props.workbookId}
              onRecord={() => {}}
              onReview={finishReview}
              onDraft={setBoundaryDraft}
              {...(boundaryDraft === null ? {} : { initialDraft: boundaryDraft })}
            />
          </>
        )}
        {stage === "preview" && candidate !== null && (
          <BackfillPreview
            priorMetrics={priorMetrics}
            candidateMetrics={candidateMetrics}
            early={early}
            candidate={candidate}
            setStage={setStage}
            save={save}
          />
        )}
        {stage === "saving" && (
          <LiveStatus as="div" class="status" busy>
            <p>Checking your spreadsheet…</p>
          </LiveStatus>
        )}
        {stage === "unknown" && (
          <Notice tone="unknown" role="static" action={<CheckSaveButton onCheck={checkChange} />}>
            <LiveStatus id="backfill-problem" urgent>
              {problem}
            </LiveStatus>
            <p class="notice-next">{saveText.doNotRepeat(true)}</p>
          </Notice>
        )}
        {stage === "restart" && (
          <Button
            onClick={() => {
              setOriginal(props.ledger);
              setOriginalWorkbookId(props.workbookId);
              setRows([{ id: 1, name: "", isin: "", amount: "" }]);
              setDate("");
              setEarly([]);
              setEarlyLedger(EMPTY_LEDGER);
              setBoundary([]);
              setBoundaryDraft(null);
              setCandidate(null);
              setCommandId(null);
              setProblem("");
              setStage("values");
            }}
          >
            Start a new review
          </Button>
        )}
        <ShowWhen value={stage === "done"}>
          <BackfillDone savedRevision={savedRevision} undone={undone} restoring={writing} recover={recover} />
        </ShowWhen>
        <ShowWhen value={stage !== "unknown" && problem}>
          {(problem) => (
            <LiveStatus id="backfill-problem" class="field-error" urgent>
              {problem}
            </LiveStatus>
          )}
        </ShowWhen>
      </div>
    </section>
  );
}
