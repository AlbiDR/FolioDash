import type { JSX } from "preact";
import { DateField } from "../../presentation/date-field";
import { Field } from "../../shared/controls/field";
import { useRef, useState } from "preact/hooks";
import type { CheckpointSaveOutcome } from "../../../../applications/session/checkpoint-model";
import type { Checkpoint, CheckpointCommand } from "../../../../core/portfolio/checkpoints";
import { MAX_NOTE_LENGTH, isSafeNote } from "../../../../core/portfolio/checkpoints";
import { type IsoDate, formatDateBrief, formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import { type EuroCents, parseItalianAmount } from "../../../../core/values/money";
import { AmountField, isUnusableAmount } from "../../presentation/amount-field";
import { Amount } from "../../presentation/privacy/privacy";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { useLeavingRows } from "../../shared/motion/leaving-rows";
import { ConfirmAction } from "../../shared/controls/confirm-action";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { ShowWhen } from "../../shared/ui/show-when";
import { CheckpointHead, PendingDescription, PreservedList, listed } from "./checkpoints-preserved";
import { Notice } from "../../shared/controls/notice";
import "./checkpoints.css";
import { saveText } from "../../presentation/save-text";
import { LiveStatus } from "../../shared/controls/live-status";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import { EmptyNote } from "../../shared/ui/empty-note";

/** The slice of the checkpoint session this screen needs. The app supplies it; nothing here talks to Google. */
export interface CheckpointScreenState {
  readonly ready: boolean;
  readonly active: readonly Checkpoint[];
  /** Saves that were sent but never confirmed. While any exists, nothing else can be saved. */
  readonly pending: readonly CheckpointCommand[];
  /** The device's record of an unsent save could not be read, so nothing can be saved. */
  readonly unreadable: boolean;
  readonly message: string;
  readonly preserved: readonly {
    readonly workbookId: string;
    readonly active: readonly Checkpoint[];
    readonly pending: readonly CheckpointCommand[];
    readonly unreadable: boolean;
  }[];
}

export type CheckpointAction = CheckpointSaveOutcome;

/**
 * Value-only checkpoints: the portfolio's total value on a day, and nothing else. They never change a
 * statement or a figure, and a deposit between two of them shows up as a jump in value.
 */
export function CheckpointsView(props: {
  readonly signedOut: boolean;
  readonly state: CheckpointScreenState;
  readonly today: IsoDate;
  readonly onAdd: (request: {
    readonly date: IsoDate;
    readonly cents: EuroCents;
    readonly note: string;
  }) => Promise<CheckpointAction>;
  readonly onVoid: (id: string) => Promise<CheckpointAction>;
  readonly onCheck: () => Promise<CheckpointAction>;
  readonly preservedText: (workbookId: string, masked: boolean) => string;
}): JSX.Element {
  const signedOut = props.signedOut;
  const [date, setDate] = useState<string>(props.today);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const [outcome, setOutcome] = useState("");
  // One for every action here, so nothing else can be sent while one is running.
  const { busy, run } = usePendingAction();
  const [confirming, setConfirming] = useState<string | null>(null);
  // What the last removal took off the chart, so one press can record it again. It lasts until the next action.
  type Removed = { date: IsoDate; cents: EuroCents; note: string };
  const [undo, showUndo] = useState<Removed | null>(null);
  // The press that records it again takes it here at once, so a second press before the screen updates finds nothing.
  const undoable = useRef<Removed | null>(null);
  const setUndo = (next: Removed | null): void => {
    undoable.current = next;
    showUndo(next);
  };
  const amountInput = useRef<HTMLInputElement>(null);
  const listHeading = useRef<HTMLHeadingElement>(null);

  async function save(event: Event): Promise<void> {
    event.preventDefault();
    setOutcome("");
    setUndo(null);
    const parsedDate = parseIsoDate(date);
    const cents = parseItalianAmount(amount);
    if (parsedDate === null) {
      setProblem("Choose a date.");
      return;
    }
    if (parsedDate > props.today) {
      setProblem("A checkpoint can be recorded only when its day has come.");
      return;
    }
    if (cents === null || cents < 0) {
      setProblem("Enter the total value as a positive amount in Italian notation, for example 12.345,67.");
      amountInput.current?.focus();
      return;
    }
    if (!isSafeNote(note)) {
      setProblem(`Keep the note under ${String(MAX_NOTE_LENGTH)} characters and do not start it with = + - or @.`);
      return;
    }
    setProblem("");
    const result = await run(() => props.onAdd({ date: parsedDate, cents, note }));
    if (result === undefined) return;
    if (result.status === "saved") {
      setAmount("");
      setNote("");
      setOutcome(saveText.checkpoint.added(result));
    } else if (result.status === "no-change") setOutcome(saveText.checkpoint.added(result));
    else setProblem(result.message);
  }

  async function remove(id: string): Promise<void> {
    const entry = entries.find((candidate) => candidate.id === id);
    setOutcome("");
    setProblem("");
    setUndo(null);
    const result = await run(() => props.onVoid(id));
    if (result === undefined) return;
    if (result.status === "saved") {
      // The row goes, and the button that had the focus with it.
      listHeading.current?.focus({ preventScroll: true });
      if (entry !== undefined) setUndo({ date: entry.date, cents: entry.cents, note: entry.note });
      else setOutcome(saveText.checkpoint.removed(result));
    } else if (result.status === "no-change") setOutcome(saveText.checkpoint.removed(result));
    else setProblem(result.message);
  }

  /** Records the removed checkpoint again as a new one. It is an ordinary save, so an unknown outcome is handled as any. */
  async function restore(): Promise<void> {
    const back = undoable.current;
    if (back === null) return;
    setUndo(null);
    setOutcome("");
    setProblem("");
    const result = await run(() => props.onAdd(back));
    if (result === undefined) return;
    if (result.status === "saved") setOutcome(saveText.checkpoint.restored(result));
    else if (result.status === "no-change") setOutcome(saveText.checkpoint.restored(result));
    else setProblem(result.message);
  }

  async function check(): Promise<void> {
    setOutcome("");
    setProblem("");
    const result = await run(() => props.onCheck());
    if (result === undefined) return;
    if (result.status === "saved") setOutcome(saveText.checkpoint.checked(result));
    else if (result.status === "no-change") setOutcome(saveText.checkpoint.checked(result));
    else setProblem(result.message);
  }

  const { state } = props;
  const blocked = signedOut || busy || !state.ready || state.pending.length > 0 || state.unreadable;
  const amountWrong = problem !== "" && isUnusableAmount(amount);
  const entries = listed(state.active);
  // Rows present when the screen opened arrive with it; a row added afterwards enters as a layer (FD-029, phase 6).
  // The rows present once the log is first ready are the ones it opened with.
  const opened = useRef<ReadonlySet<string> | null>(null);
  if (opened.current === null && state.ready) opened.current = new Set(entries.map((entry) => entry.id));
  const known = opened.current;
  // A removed checkpoint stays while it fades, so the list never snaps shut.
  const shown = useLeavingRows(entries, (entry) => entry.id).rows;

  return (
    <section class="screen checkpoints-frame" aria-label="Checkpoints">
      <div class="checkpoints">
        <Card
          title="Record a checkpoint"
          subtitle="The total value of your funds on a day between two statements. It is value only: it includes any money you paid in or took out, and it never changes a statement or a gain."
        >
          <ShowWhen value={!signedOut && !state.ready && state.message === ""}>
            <Notice tone="info">
              <p>Checking your checkpoints.</p>
            </Notice>
          </ShowWhen>
          <ShowWhen value={state.message}>
            <Notice tone="warning">
              <p>{state.message}</p>
            </Notice>
          </ShowWhen>
          <ShowWhen value={state.pending}>
            <Notice
              tone="unknown"
              role="status"
              action={
                <Button level="primary" disabled={busy} onClick={() => void check()}>
                  Check outcome
                </Button>
              }
            >
              <p>{saveText.unresolved.checkpoint}</p>
              {/* shared-allow issue-list-by-hand: the changes waiting for an answer, each drawn as its own sentence with dates and amounts, not a list of messages */}
              <ul class="checkpoint-pending">
                {state.pending.map((command) => (
                  <li key={command.id}>
                    <PendingDescription command={command} active={state.active} />
                  </li>
                ))}
              </ul>
            </Notice>
          </ShowWhen>
          <form class="checkpoint-form" onSubmit={(event) => void save(event)} noValidate>
            <DateField
              id="checkpoint-date"
              label="Date"
              value={date}
              onDate={setDate}
              notAfter={props.today}
              disabled={blocked}
            />
            <AmountField
              inputRef={amountInput}
              id="checkpoint-value"
              label="Total value"
              value={amount}
              placeholder="12.345,67"
              disabled={blocked}
              invalid={amountWrong}
              describedBy={amountWrong ? "checkpoint-problem" : undefined}
              onInput={setAmount}
            />
            <Field id="checkpoint-note" label="Note (optional)">
              {(control) => (
                <input
                  {...control}
                  type="text"
                  value={note}
                  maxLength={MAX_NOTE_LENGTH}
                  autocomplete="off"
                  disabled={blocked}
                  onInput={(event) => {
                    setNote(event.currentTarget.value);
                  }}
                />
              )}
            </Field>
            <div class="checkpoint-actions">
              <Button type="submit" level="primary" disabled={blocked}>
                Save checkpoint
              </Button>
            </div>
          </form>
          <LiveStatus class="checkpoint-feedback">{outcome}</LiveStatus>
          <ShowWhen value={problem}>
            <Notice tone="warning" role="alert" id="checkpoint-problem">
              <p>{problem}</p>
            </Notice>
          </ShowWhen>
        </Card>

        <Card
          title="Your checkpoints"
          titleRef={listHeading}
          subtitle="Newest first. On the Performance chart a day shows its latest checkpoint; every one is listed here."
        >
          {shown.length === 0 ? (
            <EmptyNote icon="checkpoint">No checkpoints yet.</EmptyNote>
          ) : (
            <>
              <CheckpointHead />
              <ul class="checkpoint-list">
                {shown.map(({ item: entry, leaving }) => (
                  <li
                    key={entry.id}
                    class={
                      leaving ? "row-leaving" : known === null || known.has(entry.id) ? undefined : "checkpoint-new"
                    }
                    inert={leaving}
                    aria-hidden={leaving ? true : undefined}
                  >
                    <span class="checkpoint-date">{formatDateBrief(entry.date)}</span>
                    <span class="checkpoint-value">
                      <Amount cents={entry.cents} />
                    </span>
                    {entry.note !== "" && <span class="checkpoint-note">{entry.note}</span>}
                    <ConfirmAction
                      look="plain"
                      class="checkpoint-ask"
                      level="quiet"
                      asking={confirming === entry.id}
                      onAsk={(asking) => {
                        setConfirming((current) => (asking ? entry.id : current === entry.id ? null : current));
                      }}
                      label="Remove"
                      name={`Remove the checkpoint of ${formatDateLong(entry.date)}`}
                      question="Take it off the chart?"
                      confirmLabel="Remove"
                      keepLabel="Keep"
                      disabled={blocked}
                      onConfirm={() => remove(entry.id)}
                    >
                      It stays in the log.
                    </ConfirmAction>
                  </li>
                ))}
              </ul>
            </>
          )}
          <ShowWhen value={undo}>
            <Notice
              tone="info"
              class="checkpoint-undo"
              action={
                <Button disabled={blocked} onClick={() => void restore()}>
                  Undo
                </Button>
              }
            >
              <p>{saveText.checkpoint.removedNotice}</p>
            </Notice>
          </ShowWhen>
          <CardDialog summary="About checkpoints">
            <p class="footnote">
              If a workbook is ever recreated from this device, checkpoints are not restored into it. This list stays on
              this device until you choose Forget this device.
            </p>
          </CardDialog>
        </Card>

        {state.preserved.map((entry) => (
          <PreservedList
            key={entry.workbookId}
            workbookId={entry.workbookId}
            active={entry.active}
            pending={entry.pending}
            unreadable={entry.unreadable}
            text={(masked) => props.preservedText(entry.workbookId, masked)}
          />
        ))}
      </div>
    </section>
  );
}
