import { ShowWhen } from "../../shared/ui/show-when";
import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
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
import { StandAside } from "./steps/stand-aside";
import { useImportStep } from "./steps/use-import-step";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { ImportGuide } from "./import-guide";
import { ImportChoice } from "./steps/import-choice";
import { ImportHeader } from "./steps/import-header";
import type { Step, StepPlace } from "./steps/step-trail";
import { LiveStatus } from "../../shared/controls/live-status";
import { OpenRow } from "../../shared/controls/open-row";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import { ButtonLink } from "../../shared/controls/actions/button-link";
import "./styles/steps.css";

type Phase =
  | { readonly name: "idle" }
  | { readonly name: "reading" }
  | { readonly name: "batch"; readonly review: ExcelHistoryReview }
  | { readonly name: "reviewed"; readonly review: ImportReview };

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
  /** Whether the ways in are on screen, and not one statement that is being entered or reviewed. */
  readonly onBeginning?: (beginning: boolean) => void;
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
  /** Counts the corrections that ended: the list of saved statements starts afresh after each. */
  const [corrections, setCorrections] = useState(0);
  const saveLocked = fileSaveLocked || manualSaveLocked || backfillSaveLocked || latestLocked;
  const [batchLocked, setBatchLocked] = useState(false);
  // What each longer way in says of itself. Both can be on the page at once, so each keeps its own.
  const [batchPlace, setBatchPlace] = useState<StepPlace>({ step: 2, stage: "dates" });
  const [earlierPlace, setEarlierPlace] = useState<StepPlace>({ step: 1, stage: "values" });
  const [recorded, setRecorded] = useState<IsoDate | null>(null);
  const recordedMessage = useStageFocus<HTMLParagraphElement>(recorded);
  // Each review is a step of its own, also when one follows another.
  const reviewHeading = useStageFocus<HTMLDivElement>(phase.name === "reviewed" ? phase : null);
  useReportedLock(batchLocked || saveLocked, props.onWorkflowLock);
  const fileSelection = useRef(0);
  /** A usable file was already under review when the one being read now was chosen. */
  const [rereading, setRereading] = useState(false);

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
    if (next === null) setCorrections((count) => count + 1);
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
    setRereading(usable);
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
  const usable =
    reviewReady || (phase.name === "batch" && phase.review.entries.some((entry) => entry.sheet.outcome.ok));
  // A file with something to review stands alone on the page, with one button back to another file. A file with nothing
  // to review leaves both ways in.
  const alone = method === "file" && (usable || (phase.name === "reading" && rereading));
  const beginning = method === "file" && !alone;
  // The picker above a review comes in with its motion and goes at once, because the page then has its other place for it.
  const left = useRef({ alone, round: 0 });
  if (left.current.alone !== alone) left.current = { alone, round: left.current.round + (alone ? 0 : 1) };
  // The sheet stays and takes the size of the step it shows next. A long review is simply there.
  const sheet = useRef<HTMLElement | null>(null);
  const stage = method === "manual" ? manualStage : method === "earlier" ? earlierPlace.stage : batchPlace.stage;
  useHeightGlide(sheet, [method, phase.name, stage, replacing === null].join(), 1.5, ["--time-notice", "--ease-morph"]);
  // The ways in come first, and one statement is a step further. Once it is saved the ways in are what comes next.
  const place = recorded !== null ? "3" : method !== "file" ? `2 ${method}` : alone ? "2 file" : "1";
  useImportStep(sheet, place, ":scope > .entry-panel:not([hidden])");
  // The way to earlier history and back stands under every stage, and a correction takes it away as well.
  const below = replacing === null ? place : `${place} replacing`;
  useImportStep(sheet, below, ":scope > :is(.earlier-row, .earlier-back)");
  const { onBeginning } = props;
  // Before the paint, so what stands under the sheet leaves with it.
  useLayoutEffect(() => {
    onBeginning?.(beginning);
  }, [beginning, onBeginning]);
  useLeaveGuard(
    reviewReady || (manualStarted && manualUnsaved) || (backfillStarted && backfillUnsaved),
    props.onUnsaved,
  );
  // A save under way, or one nobody can answer for yet, is still on the last step: only a confirmed one is past it.
  const step: Step =
    recorded !== null
      ? 4
      : fileSaveLocked || manualSaveLocked
        ? 3
        : method === "manual"
          ? manualStage
          : method === "earlier"
            ? earlierPlace.step
            : phase.name === "batch"
              ? batchPlace.step
              : phase.name === "reviewed"
                ? 2
                : 1;
  const title = props.historyMode ? "Choose your history files" : method === "earlier" ? "Add earlier history" : "";
  const earlierAvailable =
    replacing === null &&
    props.ledger.snapshots.length > 0 &&
    props.workbookId !== undefined &&
    props.save?.backfill !== undefined;
  const anySaved =
    props.ledger.snapshots.length > 0 ||
    (props.save?.revise !== undefined && props.workbookId !== undefined && (props.takenBack ?? null) !== null);
  const picker = (
    <FilePicker
      id="statement-file"
      look="button"
      level={alone ? "secondary" : "primary"}
      label={replacing === null ? "Choose Excel files" : "Choose an Excel file"}
      kind="excel"
      multiple={replacing === null}
      disabled={saveLocked || batchLocked || phase.name === "reading"}
      describedBy={alone ? undefined : "file-entry-privacy"}
      onChoose={(files) => void choose(files)}
    />
  );
  return (
    <section aria-labelledby="import-heading" class="import">
      <ImportHeader
        title={title}
        latest={ledger.snapshots.at(-1)?.date}
        connected={props.workbookId !== undefined}
        replacing={replacing !== null}
        step={
          recorded !== null || method !== "file" || phase.name !== "idle" || props.historyMode === true ? step : null
        }
      />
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
      <ShowWhen value={replacing}>
        {(correction) => (
          <ReplacingNotice
            ledger={correction.ledger}
            of={correction.of}
            disabled={saveLocked || batchLocked}
            onCancel={() => {
              restart(null);
            }}
          />
        )}
      </ShowWhen>
      <ShowWhen key={left.current.round} value={alone}>
        <div class="import-again">{picker}</div>
      </ShowWhen>
      <Card ref={sheet} class="import-workspace" data-history={props.historyMode ? "true" : undefined}>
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
              onPlace={setEarlierPlace}
            />
          )}
        </div>
        <div id="file-entry-panel" class="entry-panel" hidden={method !== "file"}>
          {!alone && (
            <>
              <div class="import-file">
                <ImportChoice
                  usual
                  title="From a bank file"
                  words="The Excel file (.xlsx) of your holdings from Fideuram. Read in this browser, never uploaded. Saving stores what you reviewed in your own Google Sheet."
                  wordsId="file-entry-privacy"
                >
                  {picker}
                </ImportChoice>
                {!props.historyMode && (
                  <ImportChoice
                    title="By hand"
                    words="Type each fund's new value. Leave a fund empty when nothing changed."
                  >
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
                  </ImportChoice>
                )}
              </div>
              <ImportGuide />
            </>
          )}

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
              onPlace={setBatchPlace}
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
            beginning && (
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
            )
          ))}
      </Card>
      {props.save === undefined && <RecordedSummary ledger={props.ledger} />}
      {props.save !== undefined && !props.historyMode && anySaved && (
        // Put aside while a statement is entered or reviewed, never taken away: it can hold a change nobody can answer for yet.
        <StandAside aside={!beginning || replacing !== null}>
          <SavedStatements
            key={corrections}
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
        </StandAside>
      )}
    </section>
  );
}
