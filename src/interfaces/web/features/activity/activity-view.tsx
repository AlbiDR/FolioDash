import type { JSX } from "preact";
import { ScreenIntro } from "../../presentation/screen-intro";
import { Field } from "../../shared/controls/field";
import { SelectField } from "../../shared/controls/select-field";
import { useMemo, useRef, useState } from "preact/hooks";
import { EXPENSE_LABELS, type ExpenseDay } from "../../../../core/expenses/work-expenses";
import { AnimatedFigure, formatFigureCount } from "../../presentation/animated-figure";
import { Amount, usePrivacy } from "../../presentation/privacy/privacy";
import { RangeSelector } from "../../shared/ui/range-selector";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import {
  ACTIVITY_SORTS,
  ACTIVITY_STATUSES,
  activityDayLabel,
  activityMonths,
  activityRows,
  activityTotals,
  activityWeeks,
  parseActivitySort,
  parseActivityStatus,
  shownSort,
  type ActivityRow,
  type ActivitySort,
  type ActivityStatus,
} from "./activity-model";
import "./styles/activity.css";
import { countOf } from "../../presentation/count-text";
import { useArrivingKeys } from "../../shared/motion/arriving-rows";
import { LiveStatus } from "../../shared/controls/live-status";
import { ListGroup, ListRow } from "../../shared/controls/rows/list-row";
import { StatusTag } from "../../shared/controls/status-tag";
import { Card } from "../../shared/controls/cards/card";
import { CardHeader } from "../../shared/controls/cards/card-header";
import { Stratum } from "../../shared/controls/cards/stratum";
import { FactList, FactRow } from "../../presentation/cards/value-ledger";

export interface ActivityViewProps {
  readonly days: readonly ExpenseDay[];
}

const STATUS_LABELS: Readonly<Record<ActivityStatus, string>> = {
  all: "All",
  complete: "Complete",
  partial: "Partial",
};
const SORT_LABELS: Readonly<Record<ActivitySort, string>> = {
  newest: "Newest first",
  oldest: "Oldest first",
  largest: "Largest first",
};

function detailOf(row: ActivityRow): string {
  return row.complete
    ? `${countOf(row.filledCount, "amount")} of ${String(EXPENSE_LABELS.length)} recorded`
    : `Missing ${row.missingLabels.map((label) => label.toLowerCase()).join(", ")}`;
}

/** The five amounts of a day, each named for a screen reader; a blank stays a dash, never a zero. */
function CategoryCells(props: { readonly row: ActivityRow }): JSX.Element {
  return (
    <span class="activity-categories">
      {EXPENSE_LABELS.map((label, index) => (
        <span key={label} class="activity-category">
          <span class="visually-hidden">{label} </span>
          <Amount cents={props.row.day.amounts[index] ?? null} />
        </span>
      ))}
    </span>
  );
}

/** Read-only browsing of recorded expense days. Totals and completeness come from the canonical expense model. */
export function ActivityView(props: ActivityViewProps): JSX.Element {
  const { days } = props;
  const [status, setStatus] = useState<ActivityStatus>("all");
  const [chosenMonth, setMonth] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ActivitySort>("newest");
  const hidden = usePrivacy();
  // While amounts are hidden the chosen sort is kept, and comes back once they are shown.
  const order = shownSort(sort, hidden);

  const months = useMemo(() => activityMonths(days), [days]);
  // A month chosen before the days changed (the sample giving way to the person's own) may no longer exist; the list and
  // the select then both read "Any month" instead of filtering by a month nobody can see.
  const month = months.some((item) => item.key === chosenMonth) ? chosenMonth : "";
  const rows = useMemo(
    () => activityRows(days, { status, month, query, sort, amountsHidden: hidden }),
    [days, status, month, query, sort, hidden],
  );
  const weeks = useMemo(() => activityWeeks(rows), [rows]);
  const totals = useMemo(() => activityTotals(rows), [rows]);
  // Surviving keyed rows glide to their new places when a filter or the sort changes what is listed; a day newly listed
  // fades in, and a day that stays is never re-faded (FD-029, phase 6).
  const list = useRef<HTMLElement>(null);
  useRowGlide(list, ".activity-row", JSON.stringify([status, month, query, order, hidden]));
  const fresh = useArrivingKeys(rows.map((row) => row.day.date));

  return (
    <section class="dash activity-dashboard" aria-label="Recorded activity">
      <ScreenIntro>Browse every recorded day, with its totals and what is still missing.</ScreenIntro>
      <Card as="section" class="cell-12 activity-tools" aria-label="Find recorded days">
        <div class="activity-controls">
          <Field label="Search" class="activity-field activity-search">
            {(control) => (
              <input
                {...control}
                type="search"
                value={query}
                placeholder={hidden ? "Dates or categories" : "Dates, categories or amounts"}
                onInput={(event) => {
                  setQuery(event.currentTarget.value);
                }}
              />
            )}
          </Field>
          <SelectField label="Month" class="activity-field" value={month} onChange={setMonth}>
            <option value="">Any month</option>
            {months.map((item) => (
              <option key={item.key} value={item.key}>
                {item.label}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Sort"
            class="activity-field"
            value={order}
            hint={hidden ? "Largest first needs amounts shown." : undefined}
            hintHidden
            onChange={(value) => {
              setSort(parseActivitySort(value));
            }}
          >
            {ACTIVITY_SORTS.map((item) => (
              <option key={item} value={item} disabled={hidden && item === "largest"}>
                {SORT_LABELS[item]}
              </option>
            ))}
          </SelectField>
          <div class="activity-field activity-status">
            <span aria-hidden="true">Status</span>
            <RangeSelector
              label="Status"
              options={ACTIVITY_STATUSES.map((item) => ({ id: item, label: STATUS_LABELS[item] }))}
              value={status}
              onChange={(item) => {
                setStatus(parseActivityStatus(item));
              }}
            />
          </div>
        </div>
      </Card>

      <Card as="aside" look="deep" class="cell-4 activity-totals" aria-label="In this view">
        <Stratum step={0}>
          <CardHeader title="In this view" titleClass="hero-name" />
          <dl class="activity-lead">
            <dt class="hero-line">Recorded total</dt>
            <dd class="hero-value">{totals.total === null ? "Not fully known" : <Amount cents={totals.total} />}</dd>
          </dl>
        </Stratum>
        <Stratum step={1} holds="text">
          <FactList>
            <FactRow label="Complete days">
              <AnimatedFigure
                value={totals.completeDays}
                text={formatFigureCount(totals.completeDays)}
                format={formatFigureCount}
              />
            </FactRow>
            <FactRow label="Partial days">
              <AnimatedFigure
                value={totals.partialDays}
                text={formatFigureCount(totals.partialDays)}
                format={formatFigureCount}
              />
            </FactRow>
          </FactList>
          <p class="hint">Partial days add only the amounts they have. Nothing is filled in.</p>
        </Stratum>
        <Stratum step={2} holds="text">
          <h3 class="activity-subhead">Categories</h3>
          <FactList>
            {EXPENSE_LABELS.map((label, index) => (
              <FactRow key={label} label={label}>
                <Amount cents={totals.categoryTotals[index] ?? null} />
              </FactRow>
            ))}
          </FactList>
        </Stratum>
      </Card>

      <Card
        as="section"
        ref={list}
        class="cell-8 activity-list"
        title="Recorded days"
        titleId="activity-list-title"
        subtitle={<>{countOf(rows.length, "day")} shown</>}
      >
        {weeks.length > 0 && (
          <div class="activity-columns" aria-hidden="true">
            <span />
            <span class="activity-categories">
              {EXPENSE_LABELS.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </span>
            <span>Status</span>
            <span>Total</span>
          </div>
        )}
        {weeks.length === 0 ? (
          <LiveStatus class="activity-empty">No recorded day matches. Clear the search or choose All.</LiveStatus>
        ) : (
          weeks.map((week) => (
            <ListGroup
              key={week.start}
              title={`Week of ${activityDayLabel(week.start)}`}
              note={countOf(week.rows.length, "day")}
            >
              {week.rows.map((row) => (
                <ListRow
                  key={row.day.date}
                  class={fresh.has(row.day.date) ? "activity-row row-new" : "activity-row"}
                  title={activityDayLabel(row.day.date)}
                  detail={detailOf(row)}
                  columns={<CategoryCells row={row} />}
                  state={
                    <StatusTag tone={row.complete ? "done" : "review"}>
                      {row.complete ? "Complete" : "Partial"}
                    </StatusTag>
                  }
                  figure={<Amount cents={row.total} />}
                />
              ))}
            </ListGroup>
          ))
        )}
      </Card>
    </section>
  );
}
