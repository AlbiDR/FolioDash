import { memo } from "preact/compat";
import type { JSX } from "preact";
import { ScreenIntro } from "../../presentation/screen-intro";
import { useKept } from "../../shared/hooks/use-kept";
import { Field } from "../../shared/controls/field";
import { SelectField } from "../../shared/controls/select-field";
import { useMemo, useRef } from "preact/hooks";
import { EXPENSE_LABELS, type ExpenseDay } from "../../../../core/expenses/work-expenses";
import { AnimatedFigure } from "../../presentation/figures/animated-figure";
import { Amount, usePrivacy } from "../../presentation/privacy/privacy";
import { RangeSelector } from "../../shared/ui/range-selector";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useLeavingRows } from "../../shared/motion/leaving-rows";
import { useNearRows } from "../../shared/motion/page/near-rows";
import { useStepCamera } from "../../shared/motion/step/step-camera";
import { ChangeCue } from "../../shared/ui/change-cue";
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
  type ActivityWeek,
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

/** The longest way, in windows, the list still glides after a search: a year of days that shrinks to one is simply there. */
const FARTHEST = 1.5;

/** What another choice changes. The names of the columns say the same in every list, so they stand still. */
const STEP_PARTS = [
  ".activity-list > .card-subtitle",
  ".activity-columns",
  ".activity-days",
  ".hero-value",
  ".value-ledger-fact-figure",
];

/** The choices above the list as one text that sorts: a month, a status, an order and no match come after what is wider. */
function placeOf(month: string, status: ActivityStatus, order: ActivitySort, found: boolean): string {
  const [state, turn] = [ACTIVITY_STATUSES.indexOf(status), ACTIVITY_SORTS.indexOf(order)];
  return `${month} ${String(state)} ${String(turn)} ${found ? "0" : "1"}`;
}

/** A month of days fills the window under the choices. The weeks past them stand apart, so the picture of a year is small. */
const IN_PICTURE = 24;

/** How many of the weeks a step takes a picture of. */
function weeksInPicture(weeks: readonly ActivityWeek[]): number {
  let days = 0;
  const past = weeks.findIndex((week) => (days += week.rows.length) > IN_PICTURE);
  return past < 0 ? weeks.length : past;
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
  const [status, setStatus] = useKept<ActivityStatus>("activity-status", "all");
  const [chosenMonth, setMonth] = useKept("activity-month", "");
  const [query, setQuery] = useKept("activity-search", "");
  const [sort, setSort] = useKept<ActivitySort>("activity-sort", "newest");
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
  const list = useRef<HTMLElement>(null);
  const screen = useRef<HTMLElement>(null);
  const dayList = useRef<HTMLDivElement>(null);
  // Another month, status or order, and a search that finds nothing, are steps: the old list leaves as a picture while the
  // new one comes in at its place, and the totals step with it.
  const place = placeOf(month, status, order, rows.length > 0);
  // Typing narrows the list under the eyes, so there the days that stay keep their place: a day that goes fades, then the
  // others glide with their weeks' names while the card eases to its new height, so none is ever drawn outside it. A day
  // newly listed fades in, and a day that stays is never re-faded (FD-029, phase 6).
  const drawn = useLeavingRows(rows, (row) => row.day.date);
  // The days that left with a step are in its picture, so the list does not keep them as well.
  const left = useRef<{ readonly place: string; readonly query: string; readonly days: ReadonlySet<string> }>({
    place,
    query,
    days: new Set(),
  });
  const stepped = left.current.place !== place;
  if (stepped)
    left.current = {
      place,
      query,
      days: new Set(drawn.rows.filter((row) => row.leaving).map((row) => row.item.day.date)),
    };
  const listed = drawn.rows.filter((row) => !row.leaving || !left.current.days.has(row.item.day.date));
  const weeks = activityWeeks(listed.map((row) => row.item));
  const near = useNearRows(listed, (row) => row.day.date, JSON.stringify([place, query, hidden]));
  const here = near.length === listed.length ? null : new Set(near.map((row) => row.item.day.date));
  const leaving = new Set(listed.filter((row) => row.leaving).map((row) => row.item.day.date));
  useHeightGlide(
    list,
    JSON.stringify([place, query, hidden, listed.length]),
    stepped ? Infinity : FARTHEST,
    stepped ? ["--time-notice", "--ease-morph"] : [],
  );
  useRowGlide(dayList, ".activity-row, .list-group-head", JSON.stringify([query, hidden, drawn.version]), FARTHEST);
  useStepCamera(screen, place, STEP_PARTS, hidden);
  const arriving = useArrivingKeys(rows.map((row) => row.day.date));
  const fresh = stepped ? new Set<string>() : arriving;

  const shown = weeks.filter((week) => week.rows.some((row) => here?.has(row.day.date) !== false));
  const cut = weeksInPicture(shown);
  // After a step what lies below the picture waits with the other far days: a press is answered at once.
  const waits = here !== null && left.current.query === query;
  const [seen, below] = [shown.slice(0, cut), shown.slice(cut)];
  const weekOf = (week: ActivityWeek): JSX.Element => (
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
  );

  return (
    <section ref={screen} class="dash activity-dashboard" aria-label="Recorded activity">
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
        subtitle={<ChangeCue value={rows.length}>{countOf(rows.length, "day")} shown</ChangeCue>}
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
        <div ref={dayList} class="activity-days">
          {weeks.length === 0 ? (
            <LiveStatus as="div">
              <EmptyNote icon="activity">No recorded day matches. Clear the search or choose All.</EmptyNote>
            </LiveStatus>
          ) : (
            seen.map(weekOf)
          )}
        </div>
        {below.length > 0 && !waits && <div>{below.map(weekOf)}</div>}
      </Card>
    </section>
  );
}
