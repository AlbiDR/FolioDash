import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { DateField } from "../../presentation/date-field";
import { LiveStatus } from "../../shared/controls/live-status";
import { StatusTag } from "../../shared/controls/status-tag";
import { formatDateLong, formatWeekdayDateLong, parseIsoDate } from "../../../../core/values/iso-date";
import { EXPENSE_LABELS, isWorkday } from "../../../../core/expenses/work-expenses";
import { Icon } from "../../shared/ui/icons";
import { ShowWhen } from "../../shared/ui/show-when";
import { ExpenseAmount, dayTone, labelFor, workdayLabel } from "./expense-format";
import { ExpenseEntryForm } from "./expense-entry-form";
import { ExpenseSaveStatus } from "./expense-save-status";
import type { ExpenseShared } from "./use-expense-editor";
import { Notice } from "../../shared/controls/notice";
import { InlineDisclosure } from "../../shared/controls/disclosure";
import { RevealGate } from "../../presentation/privacy/reveal-gate";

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
  return (
    <article class="card expense-entry" ref={editorElement} aria-labelledby="expense-entry-heading" data-dirty={dirty}>
      <div class="expense-card-heading">
        <div>
          <p class="eyebrow">Record a day</p>
          <LiveStatus
            as="h2"
            id="expense-entry-heading"
            class="card-title expense-date"
            key={editor.date}
            quietAtFirst={!moved.current}
            tabIndex={-1}
          >
            {formatWeekdayDateLong(editor.date)}
          </LiveStatus>
        </div>
        <StatusTag
          class="expense-state"
          tone={
            entryStatus.partial
              ? "review"
              : !props.ready || dirty
                ? "quiet"
                : dayTone(selectedKind, selectedConflict !== undefined && !editor.resolving)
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
      </div>
      <div class="expense-date-controls" role="group" aria-label="Choose a workday">
        <button
          type="button"
          aria-label={stepName("Previous", previousDay)}
          disabled={busy || waiting}
          onClick={() => {
            if (previousDay !== null) openDay(previousDay);
          }}
        >
          Previous
        </button>
        <button
          type="button"
          disabled={busy || waiting}
          onClick={() => {
            openDay(props.today);
          }}
        >
          Today
        </button>
        <button
          type="button"
          aria-label={stepName("Next", nextDay)}
          disabled={busy || waiting}
          onClick={() => {
            if (nextDay !== null) openDay(nextDay);
          }}
        >
          Next
        </button>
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
                <button
                  type="button"
                  aria-label={`Previous workday, ${workdayLabel(previousWorkday)}`}
                  disabled={busy || waiting}
                  onClick={() => {
                    openDay(previousWorkday);
                  }}
                >
                  <Icon name="back" size={16} />
                  {workdayLabel(previousWorkday)}
                </button>
              )}
              {nextWorkday !== null && (
                <button
                  type="button"
                  aria-label={`Next workday, ${workdayLabel(nextWorkday)}`}
                  disabled={busy || waiting}
                  onClick={() => {
                    openDay(nextWorkday);
                  }}
                >
                  {workdayLabel(nextWorkday)}
                  <Icon name="chevron" size={16} />
                </button>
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
          <button type="button" disabled={busy || waiting} onClick={discard}>
            Discard draft
          </button>
        </div>
      </ShowWhen>
      <ShowWhen value={reviewing}>
        {() => (
          <div class="expense-review" role="region" aria-label="Review correction">
            <h3 ref={reviewHeading} tabIndex={-1}>
              {filled === 0
                ? "Change this day to no onsite work?"
                : editor.resolving
                  ? "Resolve these conflicting versions?"
                  : "Review your correction"}
            </h3>
            <p>
              {filled === 0
                ? "All five fields will be blank. This past weekday will no longer count as a recorded onsite workday. The earlier entry remains in history."
                : "Confirm the amounts below. This saves a new revision and keeps the earlier entry recoverable in history."}
            </p>
            <dl>
              {EXPENSE_LABELS.map(
                (label, index) =>
                  (editor.resolving || parsed.amounts[index] !== editor.original[index]) && (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>
                        <ExpenseAmount cents={editor.original[index] ?? null} empty="Blank" />
                        <span aria-hidden="true"> → </span>
                        <span class="visually-hidden"> changes to </span>
                        <ExpenseAmount cents={parsed.amounts[index] ?? null} empty="Blank" />
                      </dd>
                    </div>
                  ),
              )}
            </dl>
            <div class="expense-entry-actions">
              <RevealGate revealClass="primary" disabled={busy}>
                {(gated) => (
                  <button
                    {...gated}
                    class="primary"
                    type="button"
                    disabled={hidden || busy}
                    onClick={() => void save(true)}
                  >
                    Confirm correction
                  </button>
                )}
              </RevealGate>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setReviewing(false);
                  editorElement.current
                    ?.querySelector<HTMLButtonElement>(".expense-save-button")
                    ?.focus({ preventScroll: true });
                }}
              >
                Keep editing
              </button>
            </div>
          </div>
        )}
      </ShowWhen>
      <ShowWhen value={destination}>
        {(destination) => (
          <div class="expense-review" role="region" aria-label="Unsaved day">
            <h3>Your changes are still here</h3>
            <p>Save this day or discard its draft before opening {formatDateLong(destination)}.</p>
            <div class="expense-entry-actions">
              <button
                type="button"
                onClick={() => {
                  setDestination(null);
                }}
              >
                Keep editing
              </button>
              <button type="button" disabled={cannotSave} onClick={() => void save()}>
                Save this day
              </button>
              <button type="button" onClick={discard}>
                Discard and open day
              </button>
            </div>
          </div>
        )}
      </ShowWhen>
      {!showForm && <ExpenseSaveStatus shared={p.shared} />}
      {showForm && feedback === "" && (
        <div class="expense-save-feedback">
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
      )}
      {earlierVersions.length > 0 && (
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
            <InlineDisclosure
              class="expense-old-version"
              key={command.id}
              summary={<>Earlier version {earlierVersions.length - index}</>}
            >
              <dl>
                {EXPENSE_LABELS.map((label, field) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>
                      <ExpenseAmount cents={command.amounts[field] ?? null} empty="Blank" />
                    </dd>
                  </div>
                ))}
              </dl>
              <RevealGate disabled={locked}>
                {(gated) => (
                  <button
                    {...gated}
                    type="button"
                    disabled={hidden || locked || !props.ready || selectedConflict !== undefined}
                    onClick={() => {
                      recoverVersion(command);
                    }}
                  >
                    Use these amounts
                  </button>
                )}
              </RevealGate>
            </InlineDisclosure>
          ))}
        </InlineDisclosure>
      )}
    </article>
  );
}
