import { ShowWhen } from "../../shared/ui/show-when";
import type { JSX } from "preact";
import { useRef, useState } from "preact/hooks";
import { type IsoDate, formatDateLong } from "../../../../core/values/iso-date";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { changeStatement, historyBefore } from "../../../../core/statements/statement-change";
import type { TakenBackStatement } from "../../../../applications/session/session-model";
import type { StatementUnits } from "../../../../core/portfolio/share-price";
import { ManualEntry } from "./manual/manual-entry";
import { BackfillEntry } from "./backfill-entry";
import { ExcelHistoryView } from "./excel-history-view";
import { Review, RecordedSummary } from "./import-review";
import { SavedStatements } from "./saved/saved-statements";
import { ReplacingNotice } from "./saved/replacing-notice";
import { prepareExcelHistory, type ExcelHistoryReview } from "../../../../applications/import/excel-history";
import type {
  ImportFile,
  ImportPreparer,
  ManualSheetBuilder,
  ImportReview,
  RemoteSave,
} from "../../../../applications/import/import-model";
import { saveText } from "../../presentation/save-text";
import { useReportedLock } from "../../shared/hooks/use-reported-lock";
import { useLeaveGuard } from "../../shared/hooks/use-leave-guard";
import { useStageFocus } from "../../shared/hooks/use-stage-focus";
import { FilePicker, fileBytesLater } from "../../shared/controls/file-picker";
import { Notice } from "../../shared/controls/notice";
import { ImportGuide } from "./import-guide";
import { LiveStatus } from "../../shared/controls/live-status";
import { OpenRow } from "../../shared/controls/open-row";
import { ScreenIntro } from "../../presentation/screen-intro";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import { ButtonLink } from "../../shared/controls/actions/button-link";

type Phase =
  | { readonly name: "idle" }
  | { readonly name: "reading" }
  | { readonly name: "batch"; readonly review: ExcelHistoryReview }
  | { readonly name: "reviewed"; readonly review: ImportReview };

const JOURNEY_STEPS = ["Values", "Money in and out", "Saved"] as const;

export function ImportView(props: {
  readonly prepare: ImportPreparer;
  readonly buildSheet: ManualSheetBuilder;
  /** The units on the retained statements, so a typed share count that makes a price jump is flagged. */
  readonly units?: readonly StatementUnits[];
  readonly ledger: LedgerState;
  /** The spreadsheet connected now, whichever way in is used: a save is checked only where it was sent. */
  readonly workbookId: string | undefined;
  readonly createRevision: () => string;
  readonly onRecord: (next: LedgerState) => void;
  /** Present once a spreadsheet is connected; statements are then saved there instead of kept in this tab. */
  readonly save?: RemoteSave;
  /** The statement the latest change removed or replaced, which can still be put back. */
  readonly takenBack?: TakenBackStatement | null;
  readonly initialPhase?: Phase;
  readonly historyMode?: boolean;
  readonly onWorkflowLock?: (locked: boolean) => void;
  /** Whether values entered here would be lost by leaving now. */
  readonly onUnsaved?: (unsaved: boolean) => void;
}): JSX.Element {
  const [phase, setPhase] = useState<Phase>(props.initialPhase ?? { name: "idle" });
  const [sheetIndex, setSheetIndex] = useState(0);
  const [date, setDate] = useState("");
  const [method, setMethod] = useState<"file" | "manual" | "earlier">("file");
  const [manualStarted, setManualStarted] = useState(false);
  const [manualStage, setManualStage] = useState<1 | 2>(1);
  const [backfillStarted, setBackfillStarted] = useState(false);
  const [fileSaveLocked, setFileSaveLocked] = useState(false);
  const [manualSaveLocked, setManualSaveLocked] = useState(false);
  const [backfillSaveLocked, setBackfillSaveLocked] = useState(false);
  const [manualUnsaved, setManualUnsaved] = useState(false);
  const [backfillUnsaved, setBackfillUnsaved] = useState(false);
  const [latestLocked, setLatestLocked] = useState(false);
  /**
   * The statement being corrected, and the history as it was when that started. The new statement is reviewed against
   * what came before it.
   */
  const [replacing, setReplacing] = useState<{
    readonly ledger: LedgerState;
    readonly of: IsoDate;
  } | null>(null);
  const saveLocked = fileSaveLocked || manualSaveLocked || backfillSaveLocked || latestLocked;
  const [batchLocked, setBatchLocked] = useState(false);
  const [recorded, setRecorded] = useState<IsoDate | null>(null);
  const recordedMessage = useStageFocus<HTMLParagraphElement>(recorded);
  // Each review is a step of its own, also when one follows another.
  const reviewHeading = useStageFocus<HTMLDivElement>(phase.name === "reviewed" ? phase : null);
  useReportedLock(batchLocked || saveLocked, props.onWorkflowLock);
  const fileSelection = useRef(0);

  const replaced = replacing?.ledger.snapshots.findIndex((snapshot) => snapshot.date === replacing.of) ?? -1;
  const ledger = replacing === null ? props.ledger : historyBefore(replacing.ledger, replaced);
  const revise = props.save?.revise?.bind(props.save);
  const save: RemoteSave | undefined =
    replacing === null || props.save === undefined || revise === undefined
      ? props.save
      : {
          ...props.save,
          record: (request, commandId, expectedRevision) =>
            revise({ kind: "replace", of: replacing.of, ...request }, commandId, expectedRevision),
          ...(replaced === replacing.ledger.snapshots.length - 1
            ? {}
            : {
                outlook: {
                  current: replacing.ledger,
                  after: (reviewed) => changeStatement(replacing.ledger, replacing.of, reviewed, "preview"),
                },
              }),
        };

  /** Starts over with an empty entry, either to correct a saved statement or to leave it. */
  function restart(next: typeof replacing): void {
    fileSelection.current++;
    setReplacing(next);
    setPhase({ name: "idle" });
    setMethod("file");
    setManualStarted(false);
    setManualStage(1);
    setManualUnsaved(false);
    setRecorded(null);
  }

  function saved(date: IsoDate): void {
    if (replacing !== null) restart(null);
    setRecorded(date);
  }

  async function choose(files: readonly File[]): Promise<void> {
    const selection = ++fileSelection.current;
    setRecorded(null);
    setPhase({ name: "reading" });
    const wrapped: ImportFile[] = files.map((file) => fileBytesLater(file));
    try {
      if (props.historyMode || wrapped.length > 1) {
        const review = await prepareExcelHistory(wrapped, props.prepare);
        if (selection === fileSelection.current) setPhase({ name: "batch", review });
        return;
      }
      const first = wrapped[0];
      if (first === undefined) return;
      const review = await props.prepare(first);
      if (
        replacing === null &&
        review.status === "reviewed" &&
        (review.sheets.length > 1 || (review.workbookSheetCount ?? 0) > 1)
      ) {
        const batch = await prepareExcelHistory(wrapped, () => Promise.resolve(review));
        if (selection === fileSelection.current) setPhase({ name: "batch", review: batch });
        return;
      }
      if (selection !== fileSelection.current) return;
      setSheetIndex(
        Math.max(0, review.status === "reviewed" ? review.sheets.findIndex((entry) => entry.outcome.ok) : 0),
      );
      setDate(review.status === "reviewed" ? (review.dateCandidate?.date ?? "") : "");
      setPhase({ name: "reviewed", review });
    } catch {
      if (selection !== fileSelection.current) return;
      setPhase({ name: "reviewed", review: { status: "unreadable-file", message: "The file could not be read." } });
    }
  }

  const reviewed = phase.name === "reviewed";
  const reviewReady =
    reviewed && phase.review.status === "reviewed" && phase.review.sheets.some((entry) => entry.outcome.ok);
  const reviewProblems = reviewed && !reviewReady;
  useLeaveGuard(
    reviewReady || (manualStarted && manualUnsaved) || (backfillStarted && backfillUnsaved),
    props.onUnsaved,
  );
  const latestStatement = ledger.snapshots.at(-1);
  const earlierAvailable =
    replacing === null &&
    props.ledger.snapshots.length > 0 &&
    props.workbookId !== undefined &&
    props.save?.backfill !== undefined;
  return (
    <section aria-labelledby="import-heading" class="import">
      <div class="import-header">
        <h2
          id="import-heading"
          class={props.historyMode || method === "earlier" ? "import-heading" : "import-heading visually-hidden"}
        >
          {props.historyMode
            ? "Choose your history files"
            : method === "earlier"
              ? "Add earlier history"
              : "New statement"}
        </h2>
        {!props.historyMode && method !== "earlier" && replacing === null && (
          <ScreenIntro class="import-context">
            {latestStatement === undefined
              ? props.workbookId === undefined
                ? "Your first statement also sets the starting balances."
                : "Your first statement. It also sets the starting balances."
              : `Latest statement: ${formatDateLong(latestStatement.date)}.`}
          </ScreenIntro>
        )}
        <ol
          class="journey-steps"
          aria-label="Import process"
          hidden={recorded === null && method === "file" && phase.name === "idle" && !props.historyMode}
        >
          {JOURNEY_STEPS.map((label, position) => {
            const number = position + 1;
            const step =
              recorded !== null
                ? 4
                : saveLocked
                  ? 3
                  : method === "manual"
                    ? manualStage
                    : phase.name === "reviewed" || phase.name === "batch"
                      ? 2
                      : 1;
            return (
              <li
                key={label}
                aria-current={step === number ? "step" : undefined}
                data-done={step > number ? "true" : undefined}
              >
                <span>0{number}</span> {label}
                {step > number && <span class="visually-hidden">, completed</span>}
              </li>
            );
          })}
        </ol>
      </div>
      <ShowWhen value={recorded}>
        {(savedDate) => (
          <Notice
            tone={props.save === undefined ? "warning" : "success"}
            action={
              <div class="import-saved-actions">
                <Button
                  level="primary"
                  onClick={() => {
                    setRecorded(null);
                  }}
                >
                  Add another
                </Button>
                <ButtonLink href="#overview">Back to Portfolio</ButtonLink>
              </div>
            }
          >
            <p ref={recordedMessage} tabIndex={-1}>
              {saveText.statement.saved(formatDateLong(savedDate), props.save !== undefined)}
            </p>
          </Notice>
        )}
      </ShowWhen>
      {replacing !== null && (
        <ReplacingNotice
          ledger={replacing.ledger}
          of={replacing.of}
          disabled={saveLocked || batchLocked}
          onCancel={() => {
            restart(null);
          }}
        />
      )}
      <Card class="import-workspace" data-history={props.historyMode ? "true" : undefined}>
        <div id="manual-entry-panel" class="entry-panel" hidden={method !== "manual"}>
          {!props.historyMode && (
            <Button
              level="quiet"
              class="method-switch"
              disabled={saveLocked || batchLocked}
              aria-controls="file-entry-panel"
              onClick={() => {
                setMethod("file");
              }}
            >
              Use an Excel file instead
            </Button>
          )}
          {manualStarted && (
            <ManualEntry
              ledger={ledger}
              createRevision={props.createRevision}
              buildSheet={props.buildSheet}
              {...(props.units === undefined ? {} : { units: props.units })}
              onRecord={props.onRecord}
              onSaveLock={setManualSaveLocked}
              onUnsaved={setManualUnsaved}
              onStage={setManualStage}
              onSaved={saved}
              {...(save === undefined ? {} : { save })}
              workbookId={props.workbookId}
            />
          )}
        </div>
        <div id="earlier-entry-panel" class="entry-panel" hidden={method !== "earlier"}>
          {backfillStarted && props.save !== undefined && props.workbookId !== undefined && (
            <BackfillEntry
              ledger={ledger}
              workbookId={props.workbookId}
              save={props.save}
              prepare={props.prepare}
              onRecord={props.onRecord}
              onLock={setBackfillSaveLocked}
              onUnsaved={setBackfillUnsaved}
            />
          )}
        </div>
        <div id="file-entry-panel" class="entry-panel" hidden={method !== "file"}>
          <div class="import-file">
            <div class="import-choice">
              <p class="import-choice-text">
                <strong>From a bank file</strong>
                <span id="file-entry-privacy">
                  The Excel file (.xlsx) of your holdings from Fideuram. Read in this browser, never uploaded. Saving
                  stores what you reviewed in your own Google Sheet.
                </span>
              </p>
              <FilePicker
                id="statement-file"
                look="button"
                label={replacing === null ? "Choose Excel files" : "Choose an Excel file"}
                kind="excel"
                multiple={replacing === null}
                disabled={saveLocked || batchLocked || phase.name === "reading"}
                describedBy="file-entry-privacy"
                onChoose={(files) => void choose(files)}
              />
            </div>
            {!props.historyMode && (
              <div class="import-choice">
                <p class="import-choice-text">
                  <strong>By hand</strong>
                  <span>Type each fund's new value. Leave a fund empty when nothing changed.</span>
                </p>
                <Button
                  class="method-switch"
                  disabled={saveLocked || batchLocked || phase.name === "reading"}
                  aria-controls="manual-entry-panel"
                  onClick={() => {
                    setManualStarted(true);
                    setMethod("manual");
                  }}
                >
                  Enter values
                </Button>
              </div>
            )}
          </div>

          <ImportGuide />

          <LiveStatus as="div" busy={phase.name === "reading"} class="status">
            <ShowWhen value={phase.name === "reading"}>
              <Notice tone="busy" role="static">
                <p>Reading and checking the file…</p>
              </Notice>
            </ShowWhen>
            <ShowWhen value={reviewProblems}>
              <Notice tone="warning" role="static">
                <p>The file was checked. It has problems, described below.</p>
              </Notice>
            </ShowWhen>
          </LiveStatus>

          {phase.name === "batch" && (
            <ExcelHistoryView
              key={fileSelection.current}
              review={phase.review}
              ledger={ledger}
              onRecord={props.onRecord}
              onLock={setBatchLocked}
              {...(save === undefined ? {} : { save })}
              workbookId={props.workbookId}
            />
          )}

          {phase.name === "reviewed" && (
            <div ref={reviewHeading} tabIndex={-1} role="region" aria-label="Statement review">
              {phase.review.status === "unreadable-file" ? (
                <Notice tone="error" title="This file cannot be read">
                  <p>{phase.review.message}</p>
                  <p class="notice-next">Choose the file exactly as the bank exported it.</p>
                </Notice>
              ) : (
                <Review
                  review={phase.review}
                  sheetIndex={sheetIndex}
                  onSheet={setSheetIndex}
                  date={date}
                  onDate={setDate}
                  onSaveLock={setFileSaveLocked}
                  locked={saveLocked}
                  ledger={ledger}
                  createRevision={props.createRevision}
                  {...(save === undefined ? {} : { save })}
                  workbookId={props.workbookId}
                  onRecord={(next, savedDate) => {
                    props.onRecord(next);
                    setFileSaveLocked(false);
                    setPhase({ name: "idle" });
                    saved(savedDate);
                  }}
                />
              )}
            </div>
          )}
        </div>
        {earlierAvailable &&
          !props.historyMode &&
          (method === "earlier" ? (
            <Button
              level="quiet"
              class="earlier-back"
              disabled={saveLocked || batchLocked}
              onClick={() => {
                setMethod("file");
              }}
            >
              Back to adding a statement
            </Button>
          ) : (
            <OpenRow
              class="earlier-row"
              disabled={saveLocked || batchLocked || phase.name === "reading"}
              controls="earlier-entry-panel"
              onClick={() => {
                setBackfillStarted(true);
                setMethod("earlier");
              }}
            >
              <span>Add earlier history</span>
            </OpenRow>
          ))}
      </Card>
      {props.save === undefined && <RecordedSummary ledger={props.ledger} />}
      {props.save !== undefined && !props.historyMode && replacing === null && (
        <SavedStatements
          ledger={props.ledger}
          {...(props.save.revise === undefined || props.workbookId === undefined
            ? {}
            : {
                actions: {
                  save: props.save,
                  workbookId: props.workbookId,
                  takenBack: props.takenBack ?? null,
                  disabled: saveLocked || batchLocked || phase.name === "reading",
                  onReplace: (of) => {
                    restart({ ledger: props.ledger, of });
                    window.scrollTo({ top: 0 });
                  },
                  onRecord: (next) => {
                    setRecorded(null);
                    props.onRecord(next);
                  },
                  onLock: setLatestLocked,
                },
              })}
        />
      )}
    </section>
  );
}
