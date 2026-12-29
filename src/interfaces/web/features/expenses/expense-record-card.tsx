import type { JSX } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import { formatDateLong, MONTH_NAMES } from "../../../../core/values/iso-date";
import {
  EXPENSE_REQUIRED_INDICES,
  expenseDayKind,
  expenseEntryStatus,
  sumExpenseAmounts,
  type ExpenseDay,
} from "../../../../core/expenses/work-expenses";
import { SelectField } from "../../shared/controls/select-field";
import { StagedDate } from "../../presentation/figures/staged-date";
import { ExpenseAmount, dayTone, labelFor, missingCostWords } from "./expense-format";
import { DayRow } from "./day-row";
import type { ExpenseShared } from "./use-expense-editor";
import { Notice } from "../../shared/controls/notice";
import { EmptyNote } from "../../shared/ui/empty-note";
import { ExpenseVersion } from "./expense-version";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { usePanelClose } from "../../shared/controls/dialog/panel-close";
import { RangeSelector } from "../../shared/ui/range-selector";
import { ShowWhen } from "../../shared/ui/show-when";
import { LengthStages } from "../../shared/ui/words/length-stages";
import { usePanelRows } from "../../shared/controls/dialog/panel-rows";
import { Card } from "../../shared/controls/cards/card";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useStepCamera } from "../../shared/motion/step/step-camera";

/** Which recorded days the card lists. */
const DAYS_SHOWN = [
  { id: "all", label: "All days" },
  { id: "attention", label: "Needs attention" },
] as const;

/** What another year, month or filter changes. In a row that keeps its place and height only what it says moves. */
const RECORD_PARTS = [
  ".expense-record > .empty-note",
  ".expense-record > .expense-record-list > li",
  ".expense-record > .expense-record-list .day-row-date",
  ".expense-record > .expense-record-list .day-row-state",
  ".expense-record > .expense-record-list .day-row-amount",
  ".expense-record > .card-dialog",
  ".expense-record > .card-dialog > button",
  ".expense-record > .hint",
];

export function ExpenseRecordCard(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  const {
    hidden,
    year,
    reviewOnly,
    setReviewOnly,
    month,
    setMonth,
    locked,
    conflicts,
    matchingDays,
    displayedDays,
    chooseVersion,
  } = x;
  const shownConflicts = conflicts.filter(
    (conflict) => Number(conflict.date.slice(0, 4)) === year && (month === "" || conflict.date.slice(5, 7) === month),
  );
  const card = useRef<HTMLElement>(null);
  const view = `${String(year)} ${month} ${String(reviewOnly)}`;
  // The page keeps its height until the glide has it: Safari pulls the scroll up as soon as a shorter page is measured.
  const page = card.current?.parentElement;
  const lastView = useRef(view);
  const unseen = useRef(false);
  if (lastView.current !== view && card.current && page) {
    page.style.minBlockSize = `${String(page.offsetHeight)}px`;
    unseen.current = card.current.getBoundingClientRect().top > window.innerHeight;
  }
  useStepCamera(card, view, RECORD_PARTS, hidden);
  // Below the window the card takes its height at once, or the page would shorten under a glide on its way there. Conflicts
  // that come or go open or close a room of their own, which a height set for the whole card would fight.
  const conflicting = shownConflicts.length > 0;
  const wasConflicting = useRef(conflicting);
  const glides = !unseen.current && conflicting === wasConflicting.current;
  useHeightGlide(card, view, glides ? Infinity : 0, ["--time-notice", "--ease-morph"]);
  useLayoutEffect(() => {
    lastView.current = view;
    wasConflicting.current = conflicting;
    card.current?.parentElement?.style.removeProperty("min-block-size");
  }, [view, conflicting]);
  return (
    <Card
      ref={card}
      as="article"
      id="expense-record"
      class="expense-record"
      title="Your record"
      titleId="expense-record-heading"
      focusable
    >
      <div class="expense-record-filters">
        <SelectField label="Month" value={month} onChange={setMonth}>
          <option value="">All months in {year}</option>
          {Array.from({ length: 12 }, (_, index) => (
            <option key={index} value={String(index + 1).padStart(2, "0")}>
              {MONTH_NAMES[index]}
            </option>
          ))}
        </SelectField>
        <RangeSelector
          label="Days shown"
          options={DAYS_SHOWN}
          value={reviewOnly ? "attention" : "all"}
          onChange={(shown) => {
            setReviewOnly(shown === "attention");
          }}
        />
      </div>
      <ShowWhen value={shownConflicts}>
        {(shown) => (
          <div class="expense-conflicts">
            {shown.map((conflict) => (
              <Notice
                key={conflict.date}
                tone="warning"
                role="static"
                class="expense-conflict"
                title={<>{formatDateLong(conflict.date)} · Conflicting versions</>}
              >
                <p>
                  Two devices changed this day. Review a version, then save a correction. No version has silently
                  replaced the other.
                </p>
                {conflict.versions.map((version, index) => (
                  <ExpenseVersion
                    key={version.revision}
                    summary={<>Version {index + 1}</>}
                    amounts={version.amounts}
                    action="Review this version"
                    locked={locked}
                    onUse={() => {
                      chooseVersion(conflict, version.amounts);
                    }}
                  />
                ))}
              </Notice>
            ))}
          </div>
        )}
      </ShowWhen>
      {/* The note comes after the list: above it, it would push down the days that leave the list. */}
      <DayList days={displayedDays} shared={p.shared} />
      {displayedDays.length === 0 && (
        <EmptyNote icon="expenses">
          {props.ready
            ? reviewOnly
              ? "Nothing needs attention in this view."
              : "No recorded days in this view yet. Start with a day above, or choose a past date to backfill."
            : "Your expense record has not been checked yet."}
        </EmptyNote>
      )}
      {matchingDays.length > displayedDays.length && (
        <CardDialog
          class="expense-record-all"
          summary="View all days"
          title={`Your record: ${month === "" ? "" : `${MONTH_NAMES[Number(month) - 1] ?? ""} `}${String(year)}${reviewOnly ? ", needing attention" : ""}`}
        >
          <DayList days={matchingDays} shared={p.shared} inPanel />
        </CardDialog>
      )}
      {matchingDays.length > displayedDays.length && (
        <p class="hint">
          {`Showing ${String(displayedDays.length)} of ${String(matchingDays.length)} recorded days in this view.`}
        </p>
      )}
    </Card>
  );
}

/**
 * Recorded days as rows that open the day in the editor. In the panel of all days it shows the panel's first screen
 * while the panel moves, and a day chosen there closes the panel before the editor takes the day and the focus.
 */
function DayList(p: {
  readonly days: readonly ExpenseDay[];
  readonly shared: ExpenseShared;
  readonly inPanel?: boolean;
}): JSX.Element {
  const { props, x } = p.shared;
  const { busy, waiting, report, showDay } = x;
  const days = usePanelRows(p.days);
  const closePanel = usePanelClose();
  return (
    <ul class="expense-record-list">
      {days.map((day, place) => {
        const status = expenseEntryStatus(day.amounts);
        const filledDay = status.filled;
        const kind = expenseDayKind(day, day.date, props.today, report.startDate);
        return (
          // Keyed by its place, as in the week: another view is the same rows with other days in them.
          <li key={place}>
            <DayRow
              date={<StagedDate date={day.date} />}
              tone={dayTone(kind, status.partial)}
              state={
                status.partial ? (
                  <LengthStages
                    words={missingCostWords(status.missingRequired.length)}
                    beside={[missingCostWords(EXPENSE_REQUIRED_INDICES.length)]}
                  />
                ) : (
                  labelFor(kind)
                )
              }
              amount={<ExpenseAmount compact cents={filledDay === 0 ? null : sumExpenseAmounts(day.amounts)} />}
              disabled={busy || waiting}
              onClick={() => {
                if (p.inPanel !== true) {
                  showDay(day.date);
                  return;
                }
                closePanel(() => {
                  showDay(day.date);
                  document.getElementById("expense-entry-heading")?.focus({ preventScroll: true });
                });
              }}
            >
              <span class="visually-hidden">{status.partial ? "Review day" : "Edit day"}</span>
            </DayRow>
          </li>
        );
      })}
    </ul>
  );
}
