import type { JSX } from "preact";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";
import type { ExpenseConflict } from "../../../../core/expenses/expense-history";
import { EXPENSE_SHORT_LABELS, type ExpenseDay } from "../../../../core/expenses/work-expenses";
import { fundEntries } from "../../../../core/portfolio/entries/fund-entries";
import type { LedgerState } from "../../../../core/portfolio/ledger";
import { type IsoDate, monthKey } from "../../../../core/values/iso-date";
import { countOf } from "../../presentation/count-text";
import { usePrivacy } from "../../presentation/privacy/privacy";
import { ScreenIntro } from "../../presentation/screen-intro";
import { ButtonLink } from "../../shared/controls/actions/button-link";
import { Card } from "../../shared/controls/cards/card";
import { LiveStatus } from "../../shared/controls/live-status";
import { Notice } from "../../shared/controls/notice";
import { ListGroup } from "../../shared/controls/rows/list-row";
import { glideTo } from "../../shared/hooks/glide-to";
import { useKept } from "../../shared/hooks/use-kept";
import { useArrivingKeys } from "../../shared/motion/arriving-rows";
import { useHeightGlide } from "../../shared/motion/height-glide";
import { useLeavingRows } from "../../shared/motion/leaving-rows";
import { useNearRows } from "../../shared/motion/page/near-rows";
import { useStepCamera } from "../../shared/motion/step/step-camera";
import { ChangeCue } from "../../shared/ui/change-cue";
import { EmptyNote } from "../../shared/ui/empty-note";
import { RangeSelector } from "../../shared/ui/range-selector";
import { useWindowWidth } from "../../shared/ui/window/use-window-width";
import { useRowGlide } from "../../shared/ui/use-row-glide";
import { ActivityItemRow } from "./activity-item";
import {
  ACTIVITY_SHOWS,
  activityGroups,
  activityList,
  activityMonths,
  listSort,
  type ActivityGroup,
  type ActivityList,
  type ActivityShow,
} from "./activity-list";
import { ACTIVITY_SORTS, ACTIVITY_STATUSES, type ActivitySort, type ActivityStatus } from "./activity-model";
import { ActivityTools } from "./activity-tools";
import { ActivityTotals } from "./activity-totals";
import { useRoom } from "../../shared/ui/window/use-room";
import "./styles/activity.css";

export interface ActivityViewProps {
  /** The month a report led here for: the page opens on what its funds took in and paid out. */
  readonly month?: string | undefined;
  readonly days: readonly ExpenseDay[];
  /** Days two devices saved differently: none of their versions is counted until one is chosen on Expenses. */
  readonly conflicts: readonly ExpenseConflict[];
  readonly ledger: LedgerState;
}

/** Where the list changes its layout, in pixels at the usual text size (activity.css). */
const WIDTHS = [289, 320, 704] as const;

const TITLES: Readonly<Record<ActivityShow, string>> = {
  all: "All activity",
  portfolio: "Portfolio activity",
  expenses: "Work expenses",
};
const STATUS_LABELS: Readonly<Record<ActivityStatus, string>> = {
  all: "All days",
  complete: "Complete",
  partial: "Incomplete",
};

function countWords(show: ActivityShow, list: ActivityList): string {
  const entries = countOf(list.entries.length, "fund entry", "fund entries");
  const days = countOf(list.rows.length, "expense day");
  return show === "all" ? `${entries}, ${days}` : show === "portfolio" ? entries : days;
}

/** The longest way, in windows, the list still glides after a search: a year of days that shrinks to one is simply there. */
const FARTHEST = 1.5;

/** What another choice changes. A part that says the same in the new view stands still. */
const STEP_PARTS = [
  ".activity-list .card-title",
  ".activity-list .card-subtitle",
  ".activity-columns",
  ".activity-days",
  ".activity-totals .hero-line",
  ".hero-value",
  ".activity-totals dt:not(.hero-line)",
  ".value-ledger-fact-figure",
  ".activity-totals .hint",
  ".activity-subhead",
];

interface Choices {
  readonly show: ActivityShow;
  readonly month: string;
  readonly status: ActivityStatus;
  readonly order: ActivitySort;
}

/** The choices above the list as one text that sorts: what is narrower comes after what is wider, and no match last. */
function placeOf({ show, month, status, order }: Choices, found: boolean): string {
  const [kind, state, turn] = [
    ACTIVITY_SHOWS.indexOf(show),
    ACTIVITY_STATUSES.indexOf(status),
    ACTIVITY_SORTS.indexOf(order),
  ];
  return `${String(kind)} ${month} ${String(state)} ${String(turn)} ${found ? "0" : "1"}`;
}

/** This many rows fill the window under the choices. The groups past them stand apart, so the picture of a year is small. */
const IN_PICTURE = 24;

/** How many of the groups a step takes a picture of. */
function groupsInPicture(groups: readonly ActivityGroup[]): number {
  let rows = 0;
  const past = groups.findIndex((group) => (rows += group.items.length) > IN_PICTURE);
  return past < 0 ? groups.length : past;
}

/** Read-only browsing of everything recorded. Every total comes from the canonical models of core. */
export function ActivityView(props: ActivityViewProps): JSX.Element {
  const { days, ledger, conflicts } = props;
  const [show, setShow] = useKept<ActivityShow>("activity-show", props.month === undefined ? "all" : "portfolio");
  const [status, setStatus] = useKept<ActivityStatus>("activity-status", "all");
  const [chosenMonth, setMonth] = useKept("activity-month", props.month ?? "");
  const [query, setQuery] = useKept("activity-search", "");
  const [sort, setSort] = useKept<ActivitySort>("activity-sort", "newest");
  const hidden = usePrivacy();
  // The list shows a day's five amounts once it is 44rem wide itself (activity.css). A phone's window never gives it that.
  const wide = useWindowWidth("widePhone", "from");
  // Where rows cannot be ordered by size the chosen sort is kept, and comes back once they can.
  const order = listSort({ show, sort, amountsHidden: hidden });

  const entries = useMemo(() => fundEntries(ledger), [ledger]);
  const months = useMemo(() => activityMonths(days, entries, show), [days, entries, show]);
  // A month that holds nothing of what is shown is not in the select; the list and the select then both read "Any month"
  // instead of filtering by a month nobody can see.
  const month = months.some((item) => item.key === chosenMonth) ? chosenMonth : "";
  const listing = useMemo(
    () =>
      activityList(days, entries, {
        show,
        status,
        month,
        query,
        sort,
        amountsHidden: hidden,
      }),
    [days, entries, show, status, month, query, sort, hidden],
  );
  const { items } = listing;
  const list = useRef<HTMLElement>(null);
  // First: what follows measures the rows where this puts them.
  useRoom(list, "activity", WIDTHS);
  const screen = useRef<HTMLElement>(null);
  const dayList = useRef<HTMLDivElement>(null);
  // Another view, month, status or order, and a search that finds nothing, are steps: the old list leaves as a picture
  // while the new one comes in at its place, and the totals step with it.
  const place = placeOf({ show, month, status, order }, items.length > 0);
  // Typing narrows the list under the eyes, so there the rows that stay keep their place: a row that goes fades, then the
  // others glide with their groups' names while the card eases to its new height, so none is ever drawn outside it. A row
  // newly listed fades in, and a row that stays is never re-faded (FD-029, phase 6).
  const drawn = useLeavingRows(items, (item) => item.key);
  // The rows that left with a step are in its picture, so the list does not keep them as well.
  const left = useRef<{
    readonly place: string;
    readonly query: string;
    readonly rows: ReadonlySet<string>;
  }>({
    place,
    query,
    rows: new Set(),
  });
  const stepped = left.current.place !== place;
  if (stepped)
    left.current = {
      place,
      query,
      rows: new Set(drawn.rows.filter((row) => row.leaving).map((row) => row.item.key)),
    };
  const listed = drawn.rows.filter((row) => !row.leaving || !left.current.rows.has(row.item.key));
  const groups = activityGroups(listed.map((row) => row.item));
  const near = useNearRows(listed, (item) => item.key, JSON.stringify([place, query, hidden]));
  const here = near.length === listed.length ? null : new Set(near.map((row) => row.item.key));
  const leaving = new Set(listed.filter((row) => row.leaving).map((row) => row.item.key));
  useHeightGlide(
    list,
    JSON.stringify([place, query, hidden, listed.length]),
    stepped ? Infinity : FARTHEST,
    stepped ? ["--time-notice", "--ease-morph"] : [],
  );
  useRowGlide(dayList, ".activity-row, .list-group-head", JSON.stringify([query, hidden, drawn.version]), FARTHEST);
  useStepCamera(screen, place, STEP_PARTS, hidden);
  const arriving = useArrivingKeys(items.map((item) => item.key));
  const fresh = stepped ? new Set<string>() : arriving;

  // A month of expenses opens as its own list. The pressed row is gone then, so its list takes the focus and comes into sight.
  const opened = useRef(false);
  const openMonth = (start: IsoDate): void => {
    opened.current = true;
    setStatus("all");
    setMonth(monthKey(start));
    setShow("expenses");
  };
  useLayoutEffect(() => {
    if (!opened.current) return;
    opened.current = false;
    document.getElementById("activity-list-title")?.focus({ preventScroll: true });
    if (list.current !== null) glideTo(list.current);
  }, [place]);

  const shown = groups.filter((group) => group.items.some((item) => here?.has(item.key) !== false));
  const cut = groupsInPicture(shown);
  // After a step what lies below the picture waits with the other far rows: a press is answered at once.
  const waits = here !== null && left.current.query === query;
  const [seen, below] = [shown.slice(0, cut), shown.slice(cut)];
  const groupOf = (group: ActivityGroup): JSX.Element => (
    <ListGroup
      key={`${show} ${group.start}`}
      title={group.title}
      rows={group.items.length}
      note={
        show === "expenses" ? countOf(group.items.filter((item) => !leaving.has(item.key)).length, "day") : undefined
      }
    >
      {group.items
        .filter((item) => here?.has(item.key) !== false)
        .map((item) => (
          <ActivityItemRow
            key={item.key}
            item={item}
            motion={leaving.has(item.key) ? "leaving" : fresh.has(item.key) ? "new" : ""}
            columns={wide}
            onMonth={openMonth}
          />
        ))}
    </ListGroup>
  );
  const narrowed = month !== "" || query.trim() !== "";

  return (
    <section ref={screen} class="dash activity-dashboard" aria-label="Activity">
      <ScreenIntro>Money in and out of your funds, and your work expenses.</ScreenIntro>
      <ActivityTools
        show={show}
        onShow={setShow}
        query={query}
        onQuery={setQuery}
        month={month}
        months={months}
        onMonth={setMonth}
        order={order}
        onSort={setSort}
        hidden={hidden}
      />
      {conflicts.length > 0 && show !== "portfolio" && (
        <Notice
          tone="warning"
          role="static"
          class="cell-12"
          title={`${countOf(conflicts.length, "day has", "days have")} two versions`}
          action={<ButtonLink href="#expenses">Open Expenses</ButtonLink>}
          beside
        >
          <p>Two devices saved different amounts, so nothing is counted here until you choose a version.</p>
        </Notice>
      )}
      <ActivityTotals show={show} list={listing} narrowed={narrowed} place={place} />
      <Card
        as="section"
        ref={list}
        class="cell-8 activity-list"
        title={TITLES[show]}
        titleId="activity-list-title"
        focusable
        subtitle={<ChangeCue value={items.length}>{countWords(show, listing)}</ChangeCue>}
        controls={
          <>
            {show === "expenses" && (
              <RangeSelector
                label="Days shown"
                options={ACTIVITY_STATUSES.map((item) => ({
                  id: item,
                  label: STATUS_LABELS[item],
                }))}
                value={status}
                onChange={setStatus}
              />
            )}
          </>
        }
      >
        {show === "expenses" && groups.length > 0 && (
          <div class="activity-columns" aria-hidden="true">
            <span />
            <span class="activity-labels">
              {EXPENSE_SHORT_LABELS.map((label) => (
                <span key={label}>{label}</span>
              ))}
            </span>
            <span>Status</span>
            <span>Total</span>
          </div>
        )}
        <div ref={dayList} class="activity-days">
          {groups.length === 0 ? (
            <LiveStatus as="div">
              <EmptyNote icon="activity">
                {narrowed || (show === "expenses" && status !== "all")
                  ? "Nothing matches. Clear the search or choose another view or month."
                  : "Nothing is recorded here yet."}
              </EmptyNote>
            </LiveStatus>
          ) : (
            seen.map(groupOf)
          )}
        </div>
        {below.length > 0 && !waits && <div>{below.map(groupOf)}</div>}
      </Card>
    </section>
  );
}
