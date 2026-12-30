import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { type IsoDate, formatDateBrief, formatDateLong, formatDayMonth } from "../../../../core/values/iso-date";
import {
  expenseDayKind,
  filledExpenseFields,
  shiftDate,
  sumExpenseAmounts,
} from "../../../../core/expenses/work-expenses";
import { Icon } from "../../shared/ui/icons";
import { ExpenseAmount, ShortDate, dayTone, weekLabelFor } from "./expense-format";
import { DayRow } from "./day-row";
import type { ExpenseShared } from "./use-expense-editor";
import { countOf } from "../../presentation/count-text";
import { RowLink } from "../../shared/controls/row-link";
import { MissingValue } from "../../presentation/missing-value";
import { IconButton } from "../../shared/controls/actions/icon-button";
import { Card } from "../../shared/controls/cards/card";
import { ShowWhen } from "../../shared/ui/show-when";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";
import { useStepCamera } from "../../shared/motion/step/step-camera";
import { usePassingMarker } from "../../shared/motion/flow/passing-marker";

/** What another week changes. In a phone's tile the weekday is the same in every week, so it stands still. */
const WEEK_PARTS = [
  ".card-subtitle",
  ".day-row-number",
  ".day-row-whole",
  ".day-row-state",
  ".day-row-amount",
  ".expense-week-footer .expense-total",
  ".expense-week-footer .hint",
];

/** The five days as their first and last, in stages; the shortest leaves the year to the days themselves. */
function weekStages(first: IsoDate, last: IsoDate): StagedWords {
  return [formatDateLong, formatDateBrief, formatDayMonth].map((format) => `${format(first)} to ${format(last)}`) as [
    string,
    ...string[],
  ];
}

export function ExpenseWeekCard(p: { readonly shared: ExpenseShared }): JSX.Element {
  const { props, x } = p.shared;
  const {
    hidden,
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
    showRecord,
  } = x;
  const card = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useStepCamera(card, dates[0] ?? "", WEEK_PARTS, hidden);
  usePassingMarker(list, dates, editor.date);
  return (
    <Card
      ref={card}
      as="article"
      class="expense-week"
      title="Your week"
      titleId="expense-week-heading"
      focusable
      // Said when the week changes, so the arrows are not silent to a screen reader.
      spoken="subtitle"
      subtitle={
        dates[0] === undefined || dates[4] === undefined ? "" : <LengthStages words={weekStages(dates[0], dates[4])} />
      }
      controls={
        <div class="expense-week-controls">
          <IconButton
            label="Previous week"
            onClick={() => {
              const date = shiftDate(week, -7);
              if (date !== null) setWeek(date);
            }}
          >
            <Icon name="back" size={20} />
          </IconButton>
          <IconButton
            label="Next week"
            onClick={() => {
              const date = shiftDate(week, 7);
              if (date !== null) setWeek(date);
            }}
          >
            <Icon name="chevron" size={20} />
          </IconButton>
        </div>
      }
    >
      <ul ref={list} class="expense-week-list">
        {dates.map((date, place) => {
          const day = props.days.find((entry) => entry.date === date);
          const kind = expenseDayKind(day, date, props.today, report.startDate);
          const conflict = conflicts.some((entry) => entry.date === date);
          return (
            // Keyed by its place: another week is the same five rows with other days in them.
            <li key={place}>
              <DayRow
                date={<ShortDate date={date} week={dates} />}
                tone={props.ready ? dayTone(kind, conflict) : "quiet"}
                state={!props.ready ? "Not checked" : conflict ? "Conflicting versions" : weekLabelFor(kind)}
                amount={
                  day === undefined || filledExpenseFields(day.amounts) === 0 ? (
                    <MissingValue spoken="Nothing recorded" />
                  ) : (
                    <ExpenseAmount compact cents={sumExpenseAmounts(day.amounts)} />
                  )
                }
                pressed={date === editor.date}
                disabled={busy || waiting}
                onClick={() => {
                  openDay(date);
                }}
              />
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
          {weekPartial > 0 ? ` ${countOf(weekPartial, "day is", "days are")} incomplete.` : " Zero-cost days count."}
        </p>
      </div>
      <ShowWhen value={report.partialDays > 0 || conflicts.length > 0}>
        <RowLink
          class="expense-review-link"
          tone="warning"
          href="#expense-record"
          onClick={(event) => {
            event.preventDefault();
            setReviewOnly(true);
            showRecord();
          }}
        >
          Needs attention: {countOf(report.partialDays + conflicts.length, "day", "days")}
        </RowLink>
      </ShowWhen>
    </Card>
  );
}
