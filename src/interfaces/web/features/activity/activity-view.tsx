import { memo } from "preact/compat";
import type { JSX } from "preact";
import { ScreenIntro } from "../../presentation/screen-intro";
import { Field } from "../../shared/controls/field";
import { SelectField } from "../../shared/controls/select-field";
import { useMemo, useRef, useState } from "preact/hooks";
import { EXPENSE_LABELS, type ExpenseDay } from "../../../../core/expenses/work-expenses";
import { AnimatedFigure } from "../../presentation/animated-figure";
import { Amount, usePrivacy } from "../../presentation/privacy/privacy";
import { RangeSelector } from "../../shared/ui/range-selector";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useLeavingRows } from "../../shared/motion/leaving-rows";
import { useNearRows } from "../../shared/motion/page/near-rows";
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
import { EmptyNote } from "../../shared/ui/empty-note";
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

/** The longest way, in windows, the list still glides: a year of days that shrinks to one is simply there. */
const FARTHEST = 1.5;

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

/** One recorded day. Drawn again only when the day or its place in a movement changes, not with every press above the list. */
const DayRow = memo(
  function DayRow(props: { readonly row: ActivityRow; readonly motion: "" | "leaving" | "new" }): JSX.Element {
    const { row, motion } = props;
    return (
      <ListRow
        class={`activity-row${motion === "" ? "" : ` row-${motion}`}`}
        inert={motion === "leaving"}
        aria-hidden={motion === "leaving" ? true : undefined}
        title={activityDayLabel(row.day.date)}
        detail={detailOf(row)}
        columns={<CategoryCells row={row} />}
        state={<StatusTag tone={row.complete ? "done" : "review"}>{row.complete ? "Complete" : "Partial"}</StatusTag>}
        figure={<Amount cents={row.total} />}
      />
    );
  },
  // Everything a row says is worked out from its day (activityRows).
  (before, after) => before.row.day === after.row.day && before.motion === after.motion,
);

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
  const totals = useMemo(() => activityTotals(rows), [rows]);
  // When a filter or the sort changes what is listed, a day that goes stays while it fades, then the others glide to their
  // places with their weeks' names while the card eases to its new height, so none is ever drawn outside it. A day newly
  // listed fades in, and a day that stays is never re-faded (FD-029, phase 6).
  const list = useRef<HTMLElement>(null);
  const drawn = useLeavingRows(rows, (row) => row.day.date);
  const weeks = activityWeeks(drawn.rows.map((row) => row.item));
  const near = useNearRows(drawn.rows, (row) => row.day.date, JSON.stringify([status, month, query, order, hidden]));
  const here = near.length === drawn.rows.length ? null : new Set(near.map((row) => row.item.day.date));
  const leaving = new Set(drawn.rows.filter((row) => row.leaving).map((row) => row.item.day.date));
  const shown = [status, month, query, order, hidden];
  useHeightGlide(list, JSON.stringify([...shown, drawn.rows.length]), FARTHEST);
  useRowGlide(list, ".activity-row, .list-group-head", JSON.stringify([...shown, drawn.version]), FARTHEST);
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
            <dd class={totals.total === null ? "hero-value activity-unknown" : "hero-value"}>
              {totals.total === null ? "Not fully known" : <Amount cents={totals.total} />}
            </dd>
          </dl>
        </Stratum>
        <Stratum step={1} holds="text">
          <FactList>
            <FactRow label="Complete days">
              <AnimatedFigure text={String(totals.completeDays)} />
            </FactRow>
            <FactRow label="Partial days">
              <AnimatedFigure text={String(totals.partialDays)} />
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
          <LiveStatus as="div">
            <EmptyNote icon="activity">No recorded day matches. Clear the search or choose All.</EmptyNote>
          </LiveStatus>
        ) : (
          weeks
            .filter((week) => week.rows.some((row) => here?.has(row.day.date) !== false))
            .map((week) => (
              <ListGroup
                key={week.start}
                title={`Week of ${activityDayLabel(week.start)}`}
                note={countOf(week.rows.filter((row) => !leaving.has(row.day.date)).length, "day")}
              >
                {week.rows
                  .filter((row) => here?.has(row.day.date) !== false)
                  .map((row) => (
                    <DayRow
                      key={row.day.date}
                      row={row}
                      motion={leaving.has(row.day.date) ? "leaving" : fresh.has(row.day.date) ? "new" : ""}
                    />
                  ))}
              </ListGroup>
            ))
        )}
      </Card>
    </section>
  );
}
