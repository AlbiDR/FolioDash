import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { DateField } from "../../presentation/date-field";
import { StatusTag } from "../../shared/controls/status-tag";
import { formatDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import { EXPENSE_LABELS, isWorkday } from "../../../../core/expenses/work-expenses";
import { Icon } from "../../shared/ui/icons";
import { ShowWhen } from "../../shared/ui/show-when";
import { dayStages } from "../../presentation/figures/staged-date";
import { ExpenseAmount, dayTone, labelFor, workdayLabel } from "./expense-format";
import { ExpenseEntryForm } from "./expense-entry-form";
import { ExpenseSaveStatus } from "./expense-save-status";
import { ExpenseVersion } from "./expense-version";
import type { ExpenseShared } from "./use-expense-editor";
import { Notice } from "../../shared/controls/notice";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { RevealGate } from "../../presentation/privacy/reveal-gate";
import { Button } from "../../shared/controls/actions/button";
import { Card } from "../../shared/controls/cards/card";
import { useStepCamera } from "../../shared/motion/step/step-camera";

/** What another day changes: the date and its state, the amounts in the fields, and what the save panel says of them. */
const DAY_PARTS = [
  ".expense-date",
  ".card-head > .expense-state",
  ".expense-jump input",
  ".expense-field input",
  ".expense-day-total .card-label",
  ".expense-day-total .expense-total",
  ".expense-entry-completeness > span:first-child",
  ".expense-entry-completeness > .expense-state",
  ".expense-no-costs",
  ".expense-save-button .pending-label > span:first-child",
  ".expense-saved-state p",
];

export function ExpenseEntryCard(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  // The day the card opened on is read as its heading; once another day is chosen, every day shown is spoken.
  const openedOn = useRef(p.shared.x.editor.date);
  const moved = useRef(false);
  if (p.shared.x.editor.date !== openedOn.current) moved.current = true;
  const {
    hidden,
    editor,
    busy,
    feedback,
    reviewing,
    setReviewing,
    destination,
    setDestination,
    editorElement,
    reviewHeading,
    unsavedHeading,
    parsed,
    entryStatus,
    filled,
    dirty,
    waiting,
    locked,
    demo,
    selectedConflict,
    earlierVersions,
    selectedKind,
    cannotSave,
    openDay,
    discard,
    save,
    recoverVersion,
    stepName,
    previousDay,
    nextDay,
    previousWorkday,
    nextWorkday,
    showForm,
  } = x;
  useStepCamera(editorElement, editor.date, DAY_PARTS, hidden);
  return (
    <Card
      as="article"
      ref={editorElement}
      class="expense-entry"
      data-dirty={dirty}
      data-noted={!isWorkday(editor.date) || editor.date > props.today}
      eyebrow="Record a day"
      title={dayStages(editor.date)}
      titleId="expense-entry-heading"
      titleClass="expense-date"
      focusable
      spoken="title"
      quietAtFirst={!moved.current}
      state={
        <StatusTag
          class="expense-state"
          // A draft waits for the person as a conflict does, so both are amber with the triangle.
          tone={
            (selectedConflict !== undefined && !editor.resolving) || dirty
              ? "review"
              : props.ready
                ? dayTone(selectedKind, entryStatus.partial)
                : "quiet"
          }
        >
          {selectedConflict !== undefined && !editor.resolving
            ? "Conflicting versions"
            : dirty
              ? "Unsaved changes"
              : props.ready
                ? labelFor(selectedKind)
                : "Not checked"}
        </StatusTag>
      }
    >
      <div class="expense-date-controls" role="group" aria-label="Choose a workday">
        <Button
          aria-label={stepName("Previous", previousDay)}
          disabled={busy || waiting}
          onClick={() => {
            if (previousDay !== null) openDay(previousDay);
          }}
        >
          Previous
        </Button>
        <Button
          disabled={busy || waiting}
          onClick={() => {
            openDay(props.today);
          }}
        >
          Today
        </Button>
        <Button
          aria-label={stepName("Next", nextDay)}
          disabled={busy || waiting}
          onClick={() => {
            if (nextDay !== null) openDay(nextDay);
          }}
        >
          Next
        </Button>
        <DateField
          id="expense-jump"
          class="expense-jump"
          label="Jump to date"
          labelHidden
          value={editor.date}
          disabled={busy || waiting}
          onDate={(value) => {
            const date = parseIsoDate(value);
            if (date !== null) openDay(date);
          }}
        />
      </div>
      <ShowWhen value={!isWorkday(editor.date)}>
        <Notice
          tone="info"
          role="static"
          class="expense-note"
          action={
            <div class="expense-note-actions">
              {previousWorkday !== null && (
                <Button
                  aria-label={`Previous workday, ${workdayLabel(previousWorkday)}`}
                  disabled={busy || waiting}
                  onClick={() => {
                    openDay(previousWorkday);
                  }}
                >
                  <Icon name="back" size={16} />
                  {workdayLabel(previousWorkday)}
                </Button>
              )}
              {nextWorkday !== null && (
                <Button
                  aria-label={`Next workday, ${workdayLabel(nextWorkday)}`}
                  disabled={busy || waiting}
                  onClick={() => {
                    openDay(nextWorkday);
                  }}
                >
                  {workdayLabel(nextWorkday)}
                  <Icon name="chevron" size={16} />
                </Button>
              )}
            </div>
          }
        >
          <p>The tracker covers Monday to Friday.</p>
        </Notice>
      </ShowWhen>
      <ShowWhen value={isWorkday(editor.date) && editor.date > props.today}>
        <Notice tone="info" role="static" class="expense-note">
          <p>This day has not happened yet. Browse ahead, and record it when it arrives.</p>
        </Notice>
      </ShowWhen>
      <ShowWhen value={showForm}>
        <ExpenseEntryForm shared={p.shared} />
      </ShowWhen>
      <ShowWhen value={showForm && dirty}>
        <div class="expense-entry-actions expense-secondary-actions">
          <Button disabled={busy || waiting} onClick={discard}>
            Discard draft
          </Button>
        </div>
      </ShowWhen>
      <ShowWhen value={reviewing}>
        {() => (
          <Notice
            tone="warning"
            role="region"
            label="Review correction"
            class="expense-review"
            titleRef={reviewHeading}
            title={
              filled === 0
                ? "Change this day to no onsite work?"
                : editor.resolving
                  ? "Resolve these conflicting versions?"
                  : "Review your correction"
            }
            action={
              <div class="expense-entry-actions">
                <RevealGate level="primary" disabled={busy}>
                  {(gated) => (
                    <Button {...gated} level="primary" disabled={hidden || busy} onClick={() => void save(true)}>
                      Confirm correction
                    </Button>
                  )}
                </RevealGate>
                <Button
                  disabled={busy}
                  onClick={() => {
                    setReviewing(false);
                    editorElement.current
                      ?.querySelector<HTMLButtonElement>(".expense-save-button")
                      ?.focus({ preventScroll: true });
                  }}
                >
                  Keep editing
                </Button>
              </div>
            }
          >
            <p>
              {filled === 0
                ? "All five fields will be blank. This past weekday will no longer count as a recorded onsite workday. The earlier entry remains in history."
                : "Confirm the amounts below. This saves a new revision and keeps the earlier entry recoverable in history."}
            </p>
            <dl class="facts stacked">
              {EXPENSE_LABELS.map(
                (label, index) =>
                  (editor.resolving || parsed.amounts[index] !== editor.original[index]) && (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        <ExpenseAmount compact cents={editor.original[index] ?? null} empty="Blank" />
                        <span aria-hidden="true"> → </span>
                        <span class="visually-hidden"> changes to </span>
                        <ExpenseAmount compact cents={parsed.amounts[index] ?? null} empty="Blank" />
                      </dd>
                    </div>
                  ),
              )}
            </dl>
          </Notice>
        )}
      </ShowWhen>
      <ShowWhen value={destination}>
        {(destination) => (
          <Notice
            tone="warning"
            role="region"
            label="Unsaved day"
            class="expense-review"
            titleRef={unsavedHeading}
            title="Your changes are still here"
            action={
              <div class="expense-entry-actions">
                <Button
                  onClick={() => {
                    setDestination(null);
                  }}
                >
                  Keep editing
                </Button>
                <Button level="primary" disabled={cannotSave} onClick={() => void save()}>
                  Save this day
                </Button>
                <Button onClick={discard}>Discard and open day</Button>
              </div>
            }
          >
            <p>Save this day or discard its draft before opening {formatDateLong(destination)}.</p>
          </Notice>
        )}
      </ShowWhen>
      {!showForm && <ExpenseSaveStatus shared={p.shared} />}
      <ShowWhen value={showForm && feedback === ""} class="expense-saved-line">
        <div class="expense-save-feedback expense-saved-state">
          <p key={String(dirty)}>
            {dirty
              ? "Your changes are not saved yet."
              : editor.revision !== null
                ? demo
                  ? "Demo entry. Changes affect this preview only."
                  : "This entry is saved."
                : "Nothing is saved until you choose Save."}
          </p>
        </div>
      </ShowWhen>
      <ShowWhen value={earlierVersions.length > 0}>
        <InlineDisclosure
          class="expense-previous"
          summary={
            <>
              Previous saved versions <span class="expense-version-count">{earlierVersions.length}</span>
            </>
          }
        >
          <p class="hint">
            Earlier entries stay in history. Use their amounts as a draft, then review and confirm a new correction.
          </p>
          {earlierVersions.map((command, index) => (
            <ExpenseVersion
              key={command.id}
              class="expense-old-version"
              summary={<>Earlier version {earlierVersions.length - index}</>}
              amounts={command.amounts}
              action="Use these amounts"
              locked={locked}
              blocked={!props.ready || selectedConflict !== undefined}
              onUse={() => {
                recoverVersion(command);
              }}
            />
          ))}
        </InlineDisclosure>
      </ShowWhen>
    </Card>
  );
}
