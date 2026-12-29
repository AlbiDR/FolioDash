import { ShowWhen } from "../../shared/ui/show-when";
import type { Corrections } from "../../presentation/statement-fix/corrections";
import type { JSX } from "preact";
import { useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { type IsoDate, parseIsoDate } from "../../../../core/values/iso-date";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { historyBefore } from "../../../../core/statements/statement-change";
import type { TakenBackStatement } from "../../../../applications/session/session-model";
import { type StatementUnits, listedFunds } from "../../../../core/portfolio/share-price";
import { keptEntry } from "./manual/kept-entry";
import type { ManualStage } from "./manual/manual-entry";
import { ManualPanel } from "./manual/manual-panel";
import type { FundColors } from "./manual/last-statement-card";
import { ExcelHistoryView } from "./excel-history-view";
import { Review, RecordedSummary } from "./import-review";
import { ImportSaved } from "./saved/import-saved";
import { ImportNotices } from "./saved/import-notices";
import { replacingSave } from "./saved/replacing-save";
import { useSavedWord } from "./saved/use-saved-word";
import type { ImportDrafts, TypedStatementDrafts } from "../../../../applications/import/import-draft";
import { NOTHING_FOUND, listPhase, useUnfinished } from "./history/open-list";
import { UnfinishedImport } from "./history/unfinished-import";
import type {
  ImportFile,
  ImportPreparer,
  ImportReview,
  ManualSheetBuilder,
  RemoteSave,
} from "../../../../applications/import/import-model";
import { useReportedLock } from "../../shared/hooks/use-reported-lock";
import { useLeaveGuard } from "../../shared/hooks/use-leave-guard";
import { useToldWait } from "../../shared/hooks/told-wait";
import { useStageFocus } from "../../shared/hooks/use-stage-focus";
import { FilePicker, fileBytesLater } from "../../shared/controls/file-picker";
import { Notice } from "../../shared/controls/notice";
import { useImportStep } from "./steps/use-import-step";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { ImportGuide } from "./import-guide";
import { ImportWays } from "./steps/import-ways";
import { ImportHeader } from "./steps/import-header";
import { fileStep, type ImportPhase, UNREADABLE } from "./steps/import-phase";
import { ALL_DONE, LAST_STEP, type Step, type StepPlace, type StepWay } from "./steps/step-trail";
import { ReadingStatus } from "./steps/reading-status";
import { OpenRow } from "../../shared/controls/open-row";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import "./styles/steps.css";

const NO_UNITS: readonly StatementUnits[] = [];

export function ImportView(props: {
  readonly prepare: ImportPreparer;
  readonly buildSheet: ManualSheetBuilder;
  /** The units on the retained statements, so a typed share count that makes a price jump is flagged. */
  readonly units?: readonly StatementUnits[];
  readonly ledger: LedgerState;
  /** Each fund's color, as every other screen shows it. */
  readonly colors?: FundColors | undefined;
  /** The spreadsheet connected now, whichever way in is used: a save is checked only where it was sent. */
  readonly workbookId: string | undefined;
  readonly createRevision: () => string;
  readonly onRecord: (next: LedgerState) => void;
  /** Present once a spreadsheet is connected; statements are then saved there instead of kept in this tab. */
  readonly save?: RemoteSave;
  /** The statement the latest change removed or replaced, which can still be put back. */
  readonly takenBack?: TakenBackStatement | null;
  /** The app's own figures for a history. With it, a saved statement can be corrected in place. */
  readonly overviewOf?: Corrections["overviewOf"] | undefined;
  /** A bank file chosen elsewhere to take a saved statement's place, which is taken up once. */
  readonly handed?: { readonly of: IsoDate; readonly files: readonly [File, ...File[]] } | undefined;
  readonly onHanded?: () => void;
  /** Keeps an unfinished list on this device until it is saved or discarded. */
  readonly drafts?: ImportDrafts;
  /** Keeps the statement being typed in the same way. */
  readonly typed?: TypedStatementDrafts;
  readonly initialPhase?: ImportPhase;
  readonly historyMode?: boolean;
  readonly onWorkflowLock?: (locked: boolean) => void;
  /** Whether values entered here would be lost by leaving now. */
  readonly onUnsaved?: (unsaved: boolean) => void;
  /** Whether the ways in are on screen, and not one statement that is being entered or reviewed. */
  readonly onBeginning?: (beginning: boolean) => void;
  /** Takes the way back from a typed statement's first step, for the title bar's arrow. */
  readonly onBack?: (back: (() => void) | null) => void;
}): JSX.Element {
  const [phase, setPhase] = useState<ImportPhase>(props.initialPhase ?? { name: "idle" });
  const [sheetIndex, setSheetIndex] = useState(0);
  const [date, setDate] = useState("");
  const [method, setMethod] = useState<"file" | "manual">("file");
  const [manualStarted, setManualStarted] = useState(false);
  const [manualStage, setManualStage] = useState<ManualStage>(1);
  const [fileSaveLocked, setFileSaveLocked] = useState(false);
  const [manualSaveLocked, setManualSaveLocked] = useState(false);
  const [manualUnsaved, setManualUnsaved] = useState(false);
  const [latestLocked, setLatestLocked] = useState(false);
  /** The statement being replaced, and the history as it was then: the new one is reviewed against what came before. */
  const [replacing, setReplacing] = useState<{
    readonly ledger: LedgerState;
    readonly of: IsoDate;
  } | null>(null);
  /** Counts the corrections that ended: the list of saved statements starts afresh after each. */
  const [corrections, setCorrections] = useState(0);
  const saveLocked = fileSaveLocked || manualSaveLocked || latestLocked;
  const [batchLocked, setBatchLocked] = useState(false);
  /** What the list says of itself. */
  const [batchPlace, setBatchPlace] = useState<StepPlace>({ step: 1, stage: "dates" });
  /** The way the last statement was added, whose steps stay on the page while it says that all of them are done. */
  const [recordedWay, setRecordedWay] = useState<StepWay>("file");
  const word = useSavedWord();
  const { recorded } = word;
  // Each review is a step of its own, also when one follows another.
  const reviewHeading = useStageFocus<HTMLDivElement>(phase.name === "reviewed" ? phase.review : null);
  useReportedLock(batchLocked || saveLocked, props.onWorkflowLock);
  const fileSelection = useRef(0);
  /** A usable file was already under review when the one being read now was chosen. */
  const [rereading, setRereading] = useState(false);
  const { told, wait } = useToldWait();
  const at = replacing?.ledger.snapshots.findIndex((snapshot) => snapshot.date === replacing.of) ?? -1;
  const ledger = replacing === null ? props.ledger : historyBefore(replacing.ledger, at);
  const save = replacing === null ? props.save : replacingSave(props.save, replacing);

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
    word.clear();
  }

  function saved(date: IsoDate, way: StepWay): void {
    if (replacing !== null) restart(null);
    // The ways in are what comes next.
    setMethod("file");
    setRecordedWay(way);
    word.say(date, replacing !== null);
  }

  function openList(list: ImportPhase): void {
    fileSelection.current++;
    word.clear();
    setMethod("file");
    setBatchPlace({ step: 1, stage: "dates" });
    setPhase(list);
  }

  /** One statement that is older than a saved one goes into the list, on the day the person gave it. */
  async function openWith(review: ImportReview, fileName: string): Promise<void> {
    const file = { name: fileName, size: 0, lastModified: 0, read: () => Promise.resolve(new Uint8Array()) };
    const dated: ImportReview =
      review.status === "reviewed"
        ? { ...review, sheets: review.sheets.map((entry) => ({ ...entry, dateCandidate: parseIsoDate(date) })) }
        : review;
    openList(await list.files([file], () => Promise.resolve(dated)));
  }

  /** Starts the replacement of a saved statement with the file chosen for it, from the top of the page. */
  function replace(of: IsoDate, files: readonly File[]): void {
    const correction = { ledger: props.ledger, of };
    restart(correction);
    window.scrollTo({ top: 0 });
    void choose(files, correction);
  }

  const { handed, onHanded } = props;
  useLayoutEffect(() => {
    if (handed === undefined) return;
    onHanded?.();
    // A statement that is gone from the history by now has no place to take.
    if (props.ledger.snapshots.some((snapshot) => snapshot.date === handed.of)) replace(handed.of, handed.files);
  }, [handed]);

  async function choose(files: readonly File[], correction = replacing): Promise<void> {
    const selection = ++fileSelection.current;
    word.clear();
    setRereading(usable);
    setPhase({ name: "reading" });
    const wrapped: ImportFile[] = files.map((file) => fileBytesLater(file));
    try {
      if (props.historyMode || wrapped.length > 1) {
        const next = await wait(list.files(wrapped, props.prepare));
        if (selection === fileSelection.current) openList(next);
        return;
      }
      const first = wrapped[0];
      if (first === undefined) return;
      const review = await wait(props.prepare(first));
      if (
        correction === null &&
        review.status === "reviewed" &&
        (review.sheets.length > 1 || (review.workbookSheetCount ?? 0) > 1)
      ) {
        const next = await list.files(wrapped, () => Promise.resolve(review));
        if (selection === fileSelection.current) openList(next);
        return;
      }
      if (selection !== fileSelection.current) return;
      setSheetIndex(
        Math.max(0, review.status === "reviewed" ? review.sheets.findIndex((entry) => entry.outcome.ok) : 0),
      );
      setDate(review.status === "reviewed" ? (review.dateCandidate?.date ?? "") : "");
      setPhase({ name: "reviewed", review, fileName: first.name });
    } catch {
      if (selection !== fileSelection.current) return;
      setPhase({ name: "reviewed", review: UNREADABLE, fileName: "" });
    }
  }

  const listed = useMemo(() => listedFunds(props.units ?? []), [props.units]);
  const reviewed = phase.name === "reviewed";
  const reviewReady =
    reviewed && phase.review.status === "reviewed" && phase.review.sheets.some((entry) => entry.outcome.ok);
  const reviewProblems = reviewed && !reviewReady;
  const batch = phase.name === "batch";
  const usable = reviewReady || batch;
  // A file with something to review stands alone on the page, with one button back to another file. A file with nothing
  // to review leaves both ways in.
  const alone = method === "file" && (usable || (phase.name === "reading" && rereading));
  const beginning = method === "file" && !alone;
  const list = useUnfinished(props.drafts, props.workbookId, props.ledger, beginning && replacing === null);
  // The picker above a review comes in with its motion and goes at once, because the page then has its other place for it.
  const left = useRef({ alone, round: 0 });
  /** A kept statement leaves no other review behind, so the picker above the one dropped leaves with its motion. */
  const kept = useRef(false);
  if (left.current.alone !== alone) {
    left.current = { alone, round: left.current.round + (alone || kept.current ? 0 : 1) };
    kept.current = false;
  }
  // The sheet stays and takes the size of the step it shows next. A long review is simply there.
  const sheet = useRef<HTMLElement | null>(null);
  const checking = phase.name === "reviewed" && phase.checking === true;
  const stage = method === "manual" ? manualStage : checking ? "check" : batchPlace.stage;
  useHeightGlide(sheet, [method, phase.name, stage, replacing === null].join(), 1.5, ["--time-notice", "--ease-morph"]);
  // The ways in come first, and one statement is a step further. Once it is saved the ways in are what comes next.
  const place = recorded !== null ? "3" : method !== "file" ? `2 ${method}` : alone ? "2 file" : "1";
  useImportStep(sheet, place, ":scope > .entry-panel:not([hidden])");
  // The way into the list and back stands under every stage, and a replacement takes it away.
  const below = replacing === null ? place : `${place} replacing`;
  useImportStep(sheet, below, ":scope > :is(.list-row, .list-back)");
  const { onBeginning } = props;
  // Before the paint, so what stands under the sheet leaves with it.
  useLayoutEffect(() => {
    onBeginning?.(beginning);
  }, [beginning, onBeginning]);
  useLeaveGuard(reviewReady || (manualStarted && manualUnsaved), props.onUnsaved);
  // A save under way, or one nobody can answer for yet, is still on the last step: only a confirmed one is past it.
  const way: StepWay = recorded !== null ? recordedWay : method === "manual" ? "hand" : batch ? "list" : "file";
  const step: Step =
    recorded !== null
      ? ALL_DONE[way]
      : fileSaveLocked || manualSaveLocked
        ? LAST_STEP[way]
        : method === "manual"
          ? manualStage
          : fileStep(phase, batchPlace.step);
  const title = props.historyMode ? "Choose your history files" : "";
  const anySaved =
    props.ledger.snapshots.length > 0 ||
    (props.save?.revise !== undefined && props.workbookId !== undefined && (props.takenBack ?? null) !== null);
  const picker = (): JSX.Element => (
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
        way={way}
        step={
          recorded !== null || method !== "file" || phase.name !== "idle" || props.historyMode === true ? step : null
        }
      />
      <ImportNotices
        recorded={recorded}
        replaced={word.replaced}
        replacing={replacing}
        ledger={props.ledger}
        remote={props.save !== undefined}
        message={word.message}
        disabled={saveLocked || batchLocked}
        round={word.round}
        chosen={phase.name === "reading" || usable}
        onAnother={() => {
          word.clear();
        }}
        onEdit={
          props.save?.revise === undefined || props.workbookId === undefined || props.overviewOf === undefined
            ? undefined
            : word.ask
        }
        onKeep={() => {
          kept.current = alone;
          restart(null);
        }}
      />
      <ShowWhen key={left.current.round} value={alone && !batch}>
        <div class="import-again">{picker()}</div>
      </ShowWhen>
      <Card ref={sheet} class="import-workspace" data-history={props.historyMode ? "true" : undefined}>
        <div id="manual-entry-panel" class="entry-panel" hidden={method !== "manual"}>
          {manualStarted && (
            <ManualPanel
              ledger={ledger}
              createRevision={props.createRevision}
              buildSheet={props.buildSheet}
              {...(props.units === undefined ? {} : { units: props.units })}
              colors={props.colors}
              onRecord={props.onRecord}
              onSaveLock={setManualSaveLocked}
              onUnsaved={setManualUnsaved}
              onStage={setManualStage}
              drafts={props.typed}
              onOlder={
                save?.revise !== undefined
                  ? (day) => {
                      openList(listPhase(NOTHING_FOUND, list.read(), { day }));
                    }
                  : undefined
              }
              onSaved={(on) => {
                saved(on, "hand");
              }}
              {...(save === undefined ? {} : { save })}
              workbookId={props.workbookId}
              locked={saveLocked || batchLocked}
              onFiles={(files) => {
                setMethod("file");
                void choose(files);
              }}
              shown={method === "manual"}
              onMethod={setMethod}
              onBack={props.onBack}
            />
          )}
        </div>
        <div id="file-entry-panel" class="entry-panel" hidden={method !== "file"}>
          {!alone && (
            <>
              <ShowWhen value={list.shown}>
                {(draft) => (
                  <UnfinishedImport
                    draft={draft}
                    ledger={props.ledger}
                    units={props.units ?? NO_UNITS}
                    disabled={saveLocked || phase.name === "reading"}
                    onGoOn={() => {
                      openList(listPhase(NOTHING_FOUND, list.read()));
                    }}
                    onDiscard={list.discard}
                  />
                )}
              </ShowWhen>
              <ImportWays
                picker={picker()}
                connected={props.workbookId !== undefined}
                disabled={saveLocked || batchLocked || phase.name === "reading"}
                typed={
                  replacing === null && (manualUnsaved || keptEntry(props.typed, props.workbookId, ledger) !== null)
                }
                onHand={
                  props.historyMode || replacing !== null
                    ? undefined
                    : () => {
                        word.clear();
                        setManualStarted(true);
                        setMethod("manual");
                      }
                }
              />
              <ImportGuide />
            </>
          )}

          <ReadingStatus reading={phase.name === "reading" && told} problems={reviewProblems} />

          {phase.name === "batch" && (
            <ExcelHistoryView
              key={fileSelection.current}
              review={phase.review}
              prepare={props.prepare}
              buildSheet={props.buildSheet}
              {...(props.drafts === undefined ? {} : { drafts: props.drafts })}
              resumed={phase.resumed}
              typing={phase.typing}
              {...(props.units === undefined ? {} : { units: props.units })}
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
                  fileName={phase.fileName}
                  correcting={replacing !== null}
                  listed={listed}
                  {...(props.units === undefined ? {} : { units: props.units })}
                  onEarlier={() => void openWith(phase.review, phase.fileName)}
                  sheetIndex={sheetIndex}
                  onSheet={setSheetIndex}
                  date={date}
                  onDate={setDate}
                  onSaveLock={setFileSaveLocked}
                  onChecking={(on) => {
                    setPhase({ ...phase, checking: on });
                  }}
                  locked={saveLocked}
                  ledger={ledger}
                  createRevision={props.createRevision}
                  {...(save === undefined ? {} : { save })}
                  workbookId={props.workbookId}
                  onRecord={(next, savedDate) => {
                    props.onRecord(next);
                    setFileSaveLocked(false);
                    setPhase({ name: "idle" });
                    saved(savedDate, "file");
                  }}
                />
              )}
            </div>
          )}
        </div>
        {replacing === null && batch && batchPlace.stage === "dates" && (
          <Button
            level="quiet"
            class="list-back"
            disabled={saveLocked || batchLocked}
            onClick={() => {
              setPhase({ name: "idle" });
            }}
          >
            Back to adding one statement
          </Button>
        )}
        {replacing === null && beginning && !props.historyMode && list.shown === null && (
          <OpenRow
            class="list-row"
            disabled={saveLocked || batchLocked || phase.name === "reading"}
            controls="file-entry-panel"
            onClick={() => {
              openList(listPhase(NOTHING_FOUND, list.read()));
            }}
          >
            <span>Add several or older statements</span>
          </OpenRow>
        )}
      </Card>
      {props.save === undefined && <RecordedSummary ledger={props.ledger} />}
      {props.save !== undefined && !props.historyMode && anySaved && (
        <ImportSaved
          round={corrections}
          ledger={props.ledger}
          save={props.save}
          workbookId={props.workbookId}
          aside={!beginning || replacing !== null}
          takenBack={props.takenBack ?? null}
          disabled={saveLocked || batchLocked || phase.name === "reading"}
          onReplace={replace}
          asked={word.asked}
          onAsked={() => {
            word.ask(null);
          }}
          overviewOf={props.overviewOf}
          onRecord={(next) => {
            word.overtaken();
            props.onRecord(next);
          }}
          onLock={setLatestLocked}
        />
      )}
    </section>
  );
}
