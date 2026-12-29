import type { JSX } from "preact";
import { FilePicker, readTextFile } from "../../shared/controls/file-picker";
import { useRef, useState } from "preact/hooks";
import {
  type HistoryStatement,
  parseHistory,
  planAttach,
  planHistory,
  runHistory,
} from "../../../../applications/import/history-import";
import { formatDateLong } from "../../../../core/values/iso-date";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import type { RecordResult, RemoteSave } from "../../../../applications/import/import-model";
import { isUncertainSave } from "../../../../applications/session/uncertain-save";
import { HistoryReady } from "./history-ready";
import type { Phase } from "./history-phase";
import { SaveProgress } from "../../shared/controls/save-progress";
import { ShowWhen } from "../../shared/ui/show-when";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { useReportedLock } from "../../shared/hooks/use-reported-lock";
import { useToldWait } from "../../shared/hooks/told-wait";
import { useStageFocus } from "../../shared/hooks/use-stage-focus";
import { SaveOutcome } from "../../presentation/save-outcome";
import { saveText } from "../../presentation/save-text";
import { useSaveCheck } from "../../presentation/use-save-check";
import { Notice } from "../../shared/controls/notice";
import { LiveStatus } from "../../shared/controls/live-status";
import { CardHeader } from "../../shared/controls/cards/card-header";

/**
 * Where focus goes once the button that led on is gone. Saving, its end and its interruption are one step in one place,
 * so whoever moves elsewhere while it runs is left there.
 */
function progressStep({ name }: Phase): string | null {
  if (name === "checked") return "checked";
  return name === "idle" || name === "reading" || name === "ready" || name === "problem" ? null : "saving";
}

export function HistoryView(props: {
  readonly ledger: LedgerState;
  /** Present once a spreadsheet is connected. Without it nothing can be saved. */
  readonly save?: RemoteSave;
  /** The spreadsheet connected now. Each save keeps the one it was sent to, so a check never looks in another. */
  readonly workbookId: string | undefined;
  readonly onLedger: (next: LedgerState) => void;
  readonly onWorkflowLock?: (locked: boolean) => void;
}): JSX.Element {
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const [fileName, setFileName] = useState("");
  const { run: startOnce } = usePendingAction();
  const { told, wait } = useToldWait();
  const { checking, check } = useSaveCheck({
    save: props.save,
    workbookId: props.workbookId,
    sent: phase.name === "stopped" || phase.name === "attach-stopped" ? phase.sent : null,
  });
  const [checkMessage, setCheckMessage] = useState("");
  /** Counts the files chosen: only the latest one is taken in. */
  const chosen = useRef(0);
  const resultHeading = useStageFocus<HTMLHeadingElement>(
    phase.name === "ready" || phase.name === "problem" ? phase.name : null,
  );
  const progress = useStageFocus<HTMLDivElement>(progressStep(phase));

  function plan(statements: readonly HistoryStatement[], ledger: LedgerState): void {
    setCheckMessage("");
    const planned = planHistory(ledger, statements);
    setPhase(
      planned.ok
        ? { name: "ready", statements, alreadyRecorded: planned.alreadyRecorded, toSave: planned.toSave }
        : { name: "problem", message: planned.message },
    );
  }

  async function choose(file: File): Promise<void> {
    const turn = ++chosen.current;
    setCheckMessage("");
    setPhase((now) => ({ name: "reading", before: now.name === "ready" ? now : null }));
    const read = await wait(readTextFile(file));
    if (turn !== chosen.current) return;
    setFileName(file.name);
    if (!read.ok) {
      setPhase({ name: "problem", message: "The file could not be read." });
      return;
    }
    const parsed = parseHistory(read.content);
    if (!parsed.ok) setPhase({ name: "problem", message: parsed.message });
    else plan(parsed.statements, props.ledger);
  }

  async function start(
    save: RemoteSave,
    statements: readonly HistoryStatement[],
    toSave: readonly HistoryStatement[],
  ): Promise<void> {
    const { workbookId } = props;
    let latest = props.ledger;
    let attached = 0;
    try {
      // Months saved earlier may be missing their bank statement. Attach those first, in one step, then save the new months.
      if (props.ledger.snapshots.length > 0 && statements.some((statement) => statement.source !== undefined)) {
        setPhase({ name: "attaching" });
        const have = await save.statementDates();
        if (have === null) {
          setPhase({
            name: "problem",
            message: saveText.attachment.notStarted,
          });
          return;
        }
        const items = planAttach(props.ledger, statements, have);
        if (items.length > 0) {
          const commandId = save.newCommandId();
          let attachedResult: RecordResult;
          try {
            attachedResult = await save.attach(items, commandId, props.ledger.revision);
          } catch {
            attachedResult = {
              status: "unknown",
              message: saveText.attachment.lost,
            };
          }
          if (attachedResult.status !== "recorded") {
            setPhase({ name: "attach-stopped", failure: attachedResult, sent: { commandId, workbookId }, statements });
            return;
          }
          latest = attachedResult.ledger;
          attached = items.length;
          props.onLedger(latest);
        }
      }
      setPhase({ name: "saving", saved: 0, total: toSave.length });
      const run = await runHistory<RecordResult>(
        async (item, expectedRevision) => {
          try {
            const result = await save.record(
              {
                date: item.date,
                statement: item.statement,
                commands: item.commands,
                ...(item.source === undefined ? {} : { source: item.source }),
              },
              item.commandId,
              expectedRevision,
            );
            if (result.status !== "recorded") return { ok: false, failure: result };
            // Kept as each answer arrives, so an error outside a save still reports every month that was saved.
            latest = result.ledger;
            return { ok: true, ledger: result.ledger };
          } catch {
            return {
              ok: false,
              failure: {
                status: "unknown",
                message: saveText.historyFile.lost,
              },
            };
          }
        },
        latest,
        toSave,
        (saved, total) => {
          setPhase({ name: "saving", saved, total });
        },
      );
      latest = run.ledger;
      props.onLedger(run.ledger);
      setPhase(
        run.stopped === null
          ? { name: "done", saved: run.saved, total: toSave.length, attached }
          : {
              name: "stopped",
              saved: run.saved,
              statement: run.stopped.statement,
              failure: run.stopped.failure,
              sent: { commandId: run.stopped.statement.commandId, workbookId },
              statements,
            },
      );
    } catch {
      props.onLedger(latest);
      setPhase({
        name: "problem",
        message: saveText.historyFile.interrupted,
      });
    }
  }

  function checkAttach(statements: readonly HistoryStatement[]): void {
    setCheckMessage("Checking your spreadsheet without writing…");
    void check(saveText.attachment.notChecked, (result) => {
      if (result.status === "recorded") {
        props.onLedger(result.ledger);
        plan(statements, result.ledger);
      } else if (result.status === "not-recorded") {
        setCheckMessage("");
        setPhase({
          name: "checked",
          message: saveText.attachment.checked(result),
        });
      } else {
        setCheckMessage(saveText.attachment.checked(result));
      }
    });
  }

  function checkStatement(statements: readonly HistoryStatement[]): void {
    setCheckMessage("Checking your spreadsheet without writing…");
    void check(saveText.historyFile.notChecked, (result) => {
      if (result.status === "recorded") {
        props.onLedger(result.ledger);
        plan(statements, result.ledger);
      } else if (result.status === "not-recorded") {
        setCheckMessage("");
        setPhase({
          name: "checked",
          message: saveText.historyFile.checked(result),
        });
      } else {
        setCheckMessage(saveText.historyFile.checked(result));
      }
    });
  }

  const reading = phase.name === "reading";
  const busy = reading || phase.name === "saving" || phase.name === "attaching" || checking;
  const uncertain = (phase.name === "stopped" || phase.name === "attach-stopped") && isUncertainSave(phase.failure);
  const locked = phase.name === "saving" || phase.name === "attaching" || checking || uncertain;
  useReportedLock(locked, props.onWorkflowLock);
  const { save } = props;
  // The last file's box stays while a short read goes on, so the next one's takes its place without a blink. Nothing can be
  // started from it meanwhile.
  const ready = phase.name === "ready" ? phase : reading && !told ? phase.before : null;
  return (
    <section aria-labelledby="history-heading" class="import">
      <CardHeader title="Import history" titleId="history-heading" titleClass="history-file-title" />
      <p class="hint">
        Saves a whole history file to your connected spreadsheet, one statement at a time, in order. Each statement is
        checked with the same rules as a single import, and each save is read back. It can be repeated safely: it
        resumes after what the spreadsheet already holds.
      </p>
      <ShowWhen value={save === undefined}>
        <Notice tone="warning">
          <p>Connect to your spreadsheet on the Your data screen first. Nothing can be saved until then.</p>
        </Notice>
      </ShowWhen>
      <FilePicker
        id="history-file"
        label="History file (.json)"
        kind="json"
        disabled={(busy && (told || !reading)) || uncertain || save === undefined}
        onChoose={([file]) => void choose(file)}
      />

      <ShowWhen value={phase.name === "problem" && phase}>
        {(problem) => (
          <Notice tone="error" title="This cannot be imported" titleRef={resultHeading}>
            <p>{problem.message}</p>
          </Notice>
        )}
      </ShowWhen>
      {ready !== null && (
        <HistoryReady
          phase={ready}
          waiting={reading}
          fileName={fileName}
          heading={resultHeading}
          {...(save === undefined
            ? {}
            : { onStart: () => void startOnce(() => start(save, ready.statements, ready.toSave)) })}
        />
      )}
      <LiveStatus as="div" elementRef={progress} tabIndex={-1} class="status" busy={busy && (told || !reading)}>
        {reading && told && <p>Reading and checking your history file…</p>}
        {checkMessage !== "" && <p>{checkMessage}</p>}
        {phase.name === "attaching" && (
          <p>Checking which bank statements are stored, and attaching the missing ones… Keep this page open.</p>
        )}
        {phase.name === "saving" && (
          <div>
            <p>
              Saving… {phase.saved} of {phase.total} saved. Keep this page open.
            </p>
            <SaveProgress saved={phase.saved} total={phase.total} />
          </div>
        )}
        {phase.name === "done" && (
          <Notice tone="success" role="static">
            <p>{saveText.historyFile.done(phase.saved, phase.attached)}</p>
          </Notice>
        )}
      </LiveStatus>
      <SaveOutcome
        level={3}
        outcome={
          phase.name === "stopped"
            ? {
                answer: phase.failure,
                title: saveText.historyFile.stoppedAfter(phase.saved),
                words: (
                  <>
                    <p>{saveText.historyFile.stopped(formatDateLong(phase.statement.date), phase.failure)}</p>
                    {!uncertain && (
                      <p class="notice-next">Choose the file again to resume from what your spreadsheet holds.</p>
                    )}
                  </>
                ),
              }
            : null
        }
        check={
          phase.name === "stopped" && save !== undefined
            ? {
                checking,
                onCheck: () => {
                  checkStatement(phase.statements);
                },
              }
            : undefined
        }
      />
      <SaveOutcome
        level={3}
        outcome={
          phase.name === "attach-stopped"
            ? {
                answer: phase.failure,
                title: isUncertainSave(phase.failure)
                  ? saveText.attachment.titleToCheck[phase.failure.status]
                  : saveText.attachment.titleNotAttached,
                words: (
                  <>
                    <p>{saveText.attachment.text(phase.failure)}</p>
                    {!uncertain && <p class="notice-next">Choose the file again to try again.</p>}
                  </>
                ),
              }
            : null
        }
        check={
          phase.name === "attach-stopped" && save !== undefined
            ? {
                checking,
                onCheck: () => {
                  checkAttach(phase.statements);
                },
              }
            : undefined
        }
      />
      {phase.name === "checked" && (
        <Notice tone="result">
          <p>{phase.message}</p>
        </Notice>
      )}
    </section>
  );
}
