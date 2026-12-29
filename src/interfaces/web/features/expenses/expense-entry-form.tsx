import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { StatusTag } from "../../shared/controls/status-tag";
import {
  EXPENSE_LABELS,
  EXPENSE_OPTIONAL_INDICES,
  EXPENSE_REQUIRED_INDICES,
  isWorkday,
} from "../../../../core/expenses/work-expenses";
import { COMMUTE_WORDS, ExpenseAmount, commuteWords } from "./expense-format";
import { ExpenseSaveStatus } from "./expense-save-status";
import type { ExpenseShared } from "./use-expense-editor";
import { AmountField } from "../../presentation/amount-field";
import { countOf } from "../../presentation/count-text";
import { PendingButton } from "../../shared/controls/pending-button";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { EMPTY_EXPENSE_DRAFT, type ExpenseDraft } from "./expense-draft";
import { RevealGate } from "../../presentation/privacy/reveal-gate";
import { Button } from "../../shared/controls/actions/button";
import { ShowWhen } from "../../shared/ui/show-when";
import { useStepCamera } from "../../shared/motion/step/step-camera";

/** What one more or one less cost changes in the save panel. The total and the fields change at once. */
const PANEL_PARTS = [
  ".expense-day-total .card-label",
  ".expense-entry-completeness > span:first-child",
  ".expense-entry-completeness > .expense-state",
  ".expense-save-button .pending-label > span:first-child",
];

export function ExpenseEntryForm(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  const focusAfterRender = useFocusAfterRender();
  const {
    hidden,
    editor,
    busy,
    parsed,
    needsCorrection,
    entryStatus,
    filled,
    missingRequired,
    requiredEntered,
    waiting,
    selectedConflict,
    total,
    cannotSave,
    updateField,
    save,
    setEditor,
    entryDisabled,
  } = x;
  const panel = useRef<HTMLDivElement>(null);
  // Only what the panel says of the amounts, not the amounts, so most keys move nothing. Another day is the card's step.
  const progress = [requiredEntered, entryStatus.complete, entryStatus.partial, total === 0].join(" ");
  useStepCamera(panel, progress, PANEL_PARTS, `${String(hidden)} ${editor.date}`);
  function renderField(index: 0 | 1 | 2 | 3 | 4): JSX.Element {
    return (
      <AmountField
        key={EXPENSE_LABELS[index]}
        id={`expense-${String(index)}`}
        class="expense-field"
        label={commuteWords(index) ?? EXPENSE_LABELS[index]}
        labelBeside={COMMUTE_WORDS}
        currency="sign"
        value={editor.draft[index]}
        error={parsed.invalid.includes(index) ? "Use a non-negative amount, for example 12,50." : undefined}
        describedBy="expense-entry-help"
        disabled={
          busy ||
          waiting ||
          !isWorkday(editor.date) ||
          editor.date > props.today ||
          !props.ready ||
          (selectedConflict !== undefined && !editor.resolving)
        }
        onReveal={props.onRevealAmounts}
        onInput={(value) => {
          updateField(index, value);
        }}
      />
    );
  }

  return (
    <>
      <div class="expense-form">
        <h3 class="expense-group-title">Daily essentials</h3>
        <div class="expense-fields expense-required-fields">{EXPENSE_REQUIRED_INDICES.map(renderField)}</div>
        <section class="expense-optional-fields" aria-labelledby="expense-optional-heading">
          <div class="expense-group-head">
            <h3 id="expense-optional-heading" class="expense-group-title">
              Optional work costs
            </h3>
            <p class="hint">Either one completes a day, including 0</p>
          </div>
          <div class="expense-fields">{EXPENSE_OPTIONAL_INDICES.map(renderField)}</div>
        </section>
        <p id="expense-entry-help" class="hint">
          Amounts in euros, like 12,50. Enter 0 when nothing was paid; blanks stay blank.
        </p>
      </div>
      <div ref={panel} class="expense-save-dock">
        <div class="expense-day-total">
          <div>
            <span class="card-label">{entryStatus.complete ? "Day total" : "Recorded so far"}</span>
            <p class="expense-total">
              <ExpenseAmount cents={filled === 0 ? null : total} />
            </p>
          </div>
          <div class="expense-entry-completeness">
            <span>
              {entryStatus.complete && requiredEntered < EXPENSE_REQUIRED_INDICES.length
                ? "Work costs recorded; day complete"
                : `${String(requiredEntered)} of ${String(EXPENSE_REQUIRED_INDICES.length)} daily costs`}
            </span>
            {entryStatus.partial && (
              <StatusTag class="expense-state" tone="review">
                {/* One text, or its picture would lay the pieces out side by side. */}
                {`${countOf(missingRequired, "daily cost needs", "daily costs need")} review`}
              </StatusTag>
            )}
            {/* Every complete day keeps its room, so an empty place tells nothing about a hidden total. */}
            {entryStatus.complete && (
              <StatusTag class="expense-state expense-zero-slot" tone="done" hidden={hidden || total !== 0}>
                Zero-cost day
              </StatusTag>
            )}
          </div>
        </div>
        <div class="expense-entry-actions">
          <ShowWhen class="expense-no-costs-room" value={filled === 0}>
            {/* shared-allow reveal-gate-by-hand: it sits beside the save slot, whose "Show amounts to edit" shows the amounts for both */}
            <Button
              class="expense-no-costs"
              disabled={hidden || entryDisabled}
              onClick={() => {
                setEditor((current) => ({
                  ...current,
                  draft: EMPTY_EXPENSE_DRAFT.map((_, index) =>
                    EXPENSE_REQUIRED_INDICES.some((field) => field === index) ? "0" : "",
                  ) as unknown as ExpenseDraft,
                }));
              }}
            >
              {editor.date === props.today ? "No costs today" : "No costs this day"}
            </Button>
          </ShowWhen>
          <RevealGate
            class="expense-save-slot"
            level="primary"
            revealClass="expense-reveal"
            label="Show amounts to edit"
            disabled={busy || waiting}
            onReveal={() => {
              props.onRevealAmounts?.();
              focusAfterRender("expense-0");
            }}
          >
            {(gated) => (
              <PendingButton
                {...gated}
                level="primary"
                class="expense-save-button"
                busy={busy}
                label={
                  editor.resolving
                    ? "Save resolution"
                    : needsCorrection
                      ? "Review correction"
                      : editor.revision !== null
                        ? "Save added expenses"
                        : entryStatus.complete
                          ? "Save day"
                          : "Save partial day"
                }
                busyLabel="Saving…"
                saved={x.saved}
                disabled={cannotSave}
                onClick={() => void save()}
              />
            )}
          </RevealGate>
        </div>
        <ExpenseSaveStatus shared={p.shared} />
      </div>
    </>
  );
}
