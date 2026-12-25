import type { JSX } from "preact";
import { formatDateLong, MONTH_NAMES, type IsoDate } from "../../../../core/values/iso-date";
import {
  expenseDayKind,
  expenseEntryStatus,
  sumExpenseAmounts,
  type ExpenseDay,
} from "../../../../core/expenses/work-expenses";
import { CheckField } from "../../shared/controls/check-field";
import { SelectField } from "../../shared/controls/select-field";
import { countOf } from "../../presentation/count-text";
import { ExpenseAmount, dayTone, labelFor } from "./expense-format";
import { DayRow } from "./day-row";
import type { ExpenseShared } from "./use-expense-editor";
import { Notice } from "../../shared/controls/notice";
import { EmptyNote } from "../../shared/ui/empty-note";
import { ExpenseVersion } from "./expense-version";
import { CardDialog } from "../../shared/controls/dialog/card-dialog";
import { usePanelClose } from "../../shared/controls/dialog/panel-close";
import { ShowWhen } from "../../shared/ui/show-when";
import { usePanelRows } from "../../shared/controls/dialog/panel-rows";
import { useFocusAfterRender } from "../../shared/hooks/use-focus-after-render";
import { Card } from "../../shared/controls/cards/card";

export function ExpenseRecordCard(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  const {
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
  return (
    <Card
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
        <CheckField
          checked={reviewOnly}
          onCheck={(checked) => {
            setReviewOnly(checked);
          }}
        >
          Needs attention only
        </CheckField>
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
      {displayedDays.length === 0 && (
        <EmptyNote icon="expenses">
          {props.ready
            ? reviewOnly
              ? "Nothing needs attention in this view."
              : "No recorded days in this view yet. Start with a day above, or choose a past date to backfill."
            : "Your expense record has not been checked yet."}
        </EmptyNote>
      )}
      <DayList days={displayedDays} shared={p.shared} />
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
  const { busy, waiting, report, openDay, editorElement } = x;
  const days = usePanelRows(p.days);
  const closePanel = usePanelClose();
  const focusAfterRender = useFocusAfterRender();
  const open = (date: IsoDate): void => {
    openDay(date);
    editorElement.current?.scrollIntoView({ behavior: "auto", block: "start" });
  };
  return (
    <ul class="expense-record-list">
      {days.map((day) => {
        const status = expenseEntryStatus(day.amounts);
        const filledDay = status.filled;
        const kind = expenseDayKind(day, day.date, props.today, report.startDate);
        return (
          <li key={day.date}>
            <DayRow
              date={formatDateLong(day.date)}
              tone={dayTone(kind, status.partial)}
              state={
                <>
                  {labelFor(kind)}
                  {status.partial
                    ? ` · ${countOf(status.missingRequired.length, "daily cost", "daily costs")} missing`
                    : ""}
                </>
              }
              amount={<ExpenseAmount compact cents={filledDay === 0 ? null : sumExpenseAmounts(day.amounts)} />}
              disabled={busy || waiting}
              onClick={() => {
                if (p.inPanel !== true) {
                  open(day.date);
                  return;
                }
                closePanel(() => {
                  open(day.date);
                  focusAfterRender("expense-entry-heading");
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
