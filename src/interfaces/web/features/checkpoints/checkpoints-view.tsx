import type { JSX } from "preact";
import { Field } from "../../shared/controls/field";
import { useRef, useState } from "preact/hooks";
import type { Checkpoint, CheckpointCommand } from "../../../../core/portfolio/checkpoints";
import { MAX_NOTE_LENGTH, isSafeNote } from "../../../../core/portfolio/checkpoints";
import { type IsoDate, formatDateBrief, formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import { type EuroCents, parseItalianAmount } from "../../../../core/values/money";
import { AmountField, isUnusableAmount } from "../../presentation/amount-field";
import { Amount } from "../../presentation/privacy/privacy";
import { usePendingAction } from "../../shared/hooks/use-pending-action";
import { useLeavingRows } from "../../shared/motion/leaving-rows";
import { CardDisclosure } from "../../shared/controls/card-disclosure";
import { Presence } from "../../shared/ui/presence";
import { CheckpointHead, PendingDescription, PreservedList, listed } from "./checkpoints-preserved";
import { Notice } from "../../shared/controls/notice";
import "./checkpoints.css";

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

/** What a save, a withdrawal or a check came to. Only `saved` and `no-change` leave nothing to explain. */
export interface CheckpointAction {
  readonly status: "saved" | "no-change" | "refused" | "not-saved" | "unknown";
  readonly message: string;
}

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
  // What the last withdrawal took off the chart, so one press can record it again. It lasts until the next action.
  type Withdrawn = { date: IsoDate; cents: EuroCents; note: string };
  const [undo, showUndo] = useState<Withdrawn | null>(null);
  // The press that records it again takes it here at once, so a second press before the screen updates finds nothing.
  const undoable = useRef<Withdrawn | null>(null);
  const setUndo = (next: Withdrawn | null): void => {
    undoable.current = next;
    showUndo(next);
  };
  const amountInput = useRef<HTMLInputElement>(null);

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
      setOutcome("Checkpoint saved.");
    } else if (result.status === "no-change") setOutcome("Nothing to change.");
    else setProblem(result.message);
  }

  async function withdraw(id: string): Promise<void> {
    const entry = entries.find((candidate) => candidate.id === id);
    setConfirming(null);
    setOutcome("");
    setProblem("");
    setUndo(null);
    const result = await run(() => props.onVoid(id));
    if (result === undefined) return;
    if (result.status === "saved") {
      if (entry !== undefined) setUndo({ date: entry.date, cents: entry.cents, note: entry.note });
      else setOutcome("Checkpoint withdrawn.");
    } else if (result.status === "no-change") setOutcome("That checkpoint was already withdrawn.");
    else setProblem(result.message);
  }

  /** Records the withdrawn checkpoint again as a new one. It is an ordinary save, so an unknown outcome is handled as any. */
  async function restore(): Promise<void> {
    const back = undoable.current;
    if (back === null) return;
    setUndo(null);
    setOutcome("");
    setProblem("");
    const result = await run(() => props.onAdd(back));
    if (result === undefined) return;
    if (result.status === "saved") setOutcome("Checkpoint restored.");
    else if (result.status === "no-change") setOutcome("Nothing to change.");
    else setProblem(result.message);
  }

  async function check(): Promise<void> {
    setOutcome("");
    setProblem("");
    const result = await run(() => props.onCheck());
    if (result === undefined) return;
    if (result.status === "saved") setOutcome("The earlier save is confirmed.");
    else if (result.status === "no-change") setOutcome("Nothing was waiting.");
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
  // A withdrawn checkpoint stays while it fades, so the list never snaps shut.
  const shown = useLeavingRows(entries, (entry) => entry.id).rows;

  return (
    <section class="screen checkpoints-frame" aria-label="Checkpoints">
      <div class="checkpoints">
        <div class="card">
          <h2 class="card-title">Record a checkpoint</h2>
          <p class="card-subtitle">
            The total value of your funds on a day between two statements. It is value only: it includes any money you
            paid in or took out, and it never changes a statement or a gain.
          </p>
          <Presence show={!signedOut && !state.ready && state.message === ""}>
            {!signedOut && !state.ready && state.message === "" && (
              <Notice tone="info">
                <p>Checking your checkpoints.</p>
              </Notice>
            )}
          </Presence>
          <Presence show={state.message !== ""}>
            {state.message !== "" && (
              <Notice tone="warning">
                <p>{state.message}</p>
              </Notice>
            )}
          </Presence>
          <Presence show={state.pending.length > 0}>
            {state.pending.length > 0 && (
              <Notice
                tone="warning"
                action={
                  <button type="button" disabled={busy} onClick={() => void check()}>
                    Check outcome
                  </button>
                }
              >
                <p>
                  A save was sent but its outcome was never confirmed. Nothing else can be saved until it is checked.
                  Checking only reads; it never sends the save again.
                </p>
                <ul class="checkpoint-pending">
                  {state.pending.map((command) => (
                    <li key={command.id}>
                      <PendingDescription command={command} active={state.active} />
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
          </Presence>
          <form class="checkpoint-form" onSubmit={(event) => void save(event)} noValidate>
            <Field id="checkpoint-date" label="Date">
              {(control) => (
                <input
                  {...control}
                  type="date"
                  value={date}
                  max={props.today}
                  disabled={blocked}
                  onInput={(event) => {
                    setDate(event.currentTarget.value);
                  }}
                />
              )}
            </Field>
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
              <button type="submit" disabled={blocked}>
                Save checkpoint
              </button>
            </div>
          </form>
          <p class="checkpoint-feedback" role="status" aria-live="polite">
            {outcome}
          </p>
          <Presence show={problem !== ""}>
            {problem !== "" && (
              <Notice tone="warning" role="alert" id="checkpoint-problem">
                <p>{problem}</p>
              </Notice>
            )}
          </Presence>
        </div>

        <div class="card">
          <h2 class="card-title">Your checkpoints</h2>
          <p class="card-subtitle">
            Newest first. On the Performance chart a day shows its latest checkpoint; every one is listed here.
          </p>
          {shown.length === 0 ? (
            <p class="empty-note">No checkpoints yet.</p>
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
                    {confirming === entry.id ? (
                      <span
                        class="checkpoint-confirm"
                        role="group"
                        aria-label={`Withdraw the checkpoint of ${formatDateLong(entry.date)}`}
                      >
                        <span>Take it off the chart? It stays in the log.</span>
                        <button type="button" disabled={blocked} onClick={() => void withdraw(entry.id)}>
                          Withdraw
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirming(null);
                          }}
                        >
                          Keep
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        class="quiet-action"
                        disabled={blocked}
                        aria-label={`Withdraw the checkpoint of ${formatDateLong(entry.date)}`}
                        onClick={() => {
                          setConfirming(entry.id);
                        }}
                      >
                        Withdraw
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          <Presence show={undo !== null}>
            {undo !== null && (
              <Notice
                tone="info"
                class="checkpoint-undo"
                action={
                  <button type="button" class="quiet-action" disabled={blocked} onClick={() => void restore()}>
                    Undo
                  </button>
                }
              >
                <p>Checkpoint withdrawn.</p>
              </Notice>
            )}
          </Presence>
          <CardDisclosure summary="About checkpoints">
            <p class="footnote">
              If a workbook is ever recreated from this device, checkpoints are not restored into it. This list stays on
              this device until you choose Forget this device.
            </p>
          </CardDisclosure>
        </div>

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
