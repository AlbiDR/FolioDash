import type { JSX } from "preact";
import { StatusTag } from "../../shared/controls/status-tag";
import { formatDateLong } from "../../../../core/values/iso-date";
import {
  expenseDayKind,
  filledExpenseFields,
  shiftDate,
  sumExpenseAmounts,
} from "../../../../core/expenses/work-expenses";
import { Icon } from "../../shared/ui/icons";
import { ExpenseAmount, dayTone, shortDate, weekLabelFor } from "./expense-format";
import type { ExpenseShared } from "./use-expense-editor";
import { countOf } from "../../presentation/count-text";
import { RowLink } from "../../shared/controls/row-link";
import { OpenRow } from "../../shared/controls/open-row";
import { MissingValue } from "../../presentation/missing-value";
import { LiveStatus } from "../../shared/controls/live-status";
import { IconButton } from "../../shared/controls/actions/icon-button";

export function ExpenseWeekCard(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  const {
    editor,
    week,
    setWeek,
    busy,
    setReviewOnly,
    waiting,
    conflicts,
    report,
    dates,
    weekDays,
    weekHasConflict,
    weekTotal,
    weekPartial,
    openDay,
  } = x;
  return (
    <article class="card expense-week" aria-labelledby="expense-week-heading">
      <div class="expense-card-heading">
        <div>
          <h2 id="expense-week-heading" class="card-title" tabIndex={-1}>
            Your week
          </h2>
          {/* Said when the week changes, so the arrows are not silent to a screen reader. */}
          <LiveStatus class="card-subtitle" quietAtFirst>
            {dates[0] === undefined ? "" : formatDateLong(dates[0])} to{" "}
            {dates[4] === undefined ? "" : formatDateLong(dates[4])}
          </LiveStatus>
        </div>
        <div class="expense-week-controls">
          <IconButton
            bare
            label="Previous week"
            onClick={() => {
              const date = shiftDate(week, -7);
              if (date !== null) setWeek(date);
            }}
          >
            <Icon name="back" size={18} />
          </IconButton>
          <IconButton
            bare
            label="Next week"
            onClick={() => {
              const date = shiftDate(week, 7);
              if (date !== null) setWeek(date);
            }}
          >
            <Icon name="chevron" size={18} />
          </IconButton>
        </div>
      </div>
      <ul class="expense-week-list">
        {dates.map((date) => {
          const day = props.days.find((entry) => entry.date === date);
          const kind = expenseDayKind(day, date, props.today, report.startDate);
          const conflict = conflicts.some((entry) => entry.date === date);
          return (
            <li key={date}>
              <OpenRow
                pressed={date === editor.date}
                disabled={busy || waiting}
                onClick={() => {
                  openDay(date);
                }}
              >
                <span class="expense-week-date">{shortDate(date)}</span>
                <StatusTag class="expense-week-state" tone={props.ready ? dayTone(kind, conflict) : "quiet"}>
                  {!props.ready ? "Not checked" : conflict ? "Conflicting versions" : weekLabelFor(kind)}
                </StatusTag>
                <span class="expense-week-amount">
                  {day === undefined || filledExpenseFields(day.amounts) === 0 ? (
                    <MissingValue spoken="Nothing recorded" />
                  ) : (
                    <ExpenseAmount compact cents={sumExpenseAmounts(day.amounts)} />
                  )}
                </span>
              </OpenRow>
            </li>
          );
        })}
      </ul>
      <div class="expense-week-footer">
        <span class="card-label">Week total</span>
        <p class="expense-total">
          <ExpenseAmount
            compact
            cents={
              !props.ready || weekHasConflict || !weekDays.some((day) => filledExpenseFields(day.amounts) > 0)
                ? null
                : weekTotal
            }
          />
        </p>
        <p class="hint">
          {weekHasConflict
            ? "Resolve this week’s conflicting versions before its total can be shown."
            : "Known amounts only."}
          {weekPartial > 0 ? ` ${countOf(weekPartial, "day needs", "days need")} review.` : " Zero-cost days count."}
        </p>
      </div>
      {(report.partialDays > 0 || conflicts.length > 0) && (
        <RowLink
          class="expense-review-link"
          tone="warning"
          href="#expense-record"
          onClick={(event) => {
            event.preventDefault();
            setReviewOnly(true);
            document.getElementById("expense-record")?.scrollIntoView({ behavior: "auto", block: "start" });
          }}
        >
          Needs attention: {countOf(report.partialDays + conflicts.length, "day", "days")}
        </RowLink>
      )}
    </article>
  );
}
