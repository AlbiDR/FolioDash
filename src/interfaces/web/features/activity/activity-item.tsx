import type { JSX } from "preact";
import { memo } from "preact/compat";
import {
  EXPENSE_LABELS,
  EXPENSE_REQUIRED_INDICES,
  EXPENSE_SHORT_LABELS,
} from "../../../../core/expenses/work-expenses";
import type { FundEntry } from "../../../../core/portfolio/entries/fund-entries";
import { type IsoDate, formatDayMonth, formatDayMonthLong, formatWeekdayLong } from "../../../../core/values/iso-date";
import { countOf } from "../../presentation/count-text";
import { Amount } from "../../presentation/privacy/privacy";
import { ListRow } from "../../shared/controls/rows/list-row";
import { StatusTag } from "../../shared/controls/status-tag";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";
import type { ActivityItem } from "./activity-list";
import { activityDayLabel, type ActivityRow } from "./activity-model";

/** What a statement says happened to a fund, beside its money. A sale of part of it cannot be told from a payout. */
const EVENTS: Readonly<Partial<Record<FundEntry["action"], string>>> = {
  Add: "New fund",
  Close: "Sold all",
  Reopen: "Bought again",
};

/** A day in the lengths an entry says it in: "Sunday 1 November", "Sun 1 Nov" and "1 Nov". */
type EntryDay = readonly [string, string, string];
const entryDay = (date: IsoDate): EntryDay => [
  `${formatWeekdayLong(date)} ${formatDayMonthLong(date)}`,
  activityDayLabel(date),
  formatDayMonth(date),
];
function entryStages(event: string | undefined, [whole, long, short]: EntryDay): StagedWords {
  if (event === undefined)
    return [`Statement of ${whole}`, `Statement of ${long}`, `Statement ${short}`, `Statement ${short}`];
  return [
    `${event}, statement of ${whole}`,
    `${event}, statement of ${long}`,
    `${event}, statement ${short}`,
    `${event}, ${short}`,
  ];
}
/** What had been put in by the first statement, on the days before it that nobody recorded. */
function openingStages([whole, long, short]: EntryDay): StagedWords {
  return [
    `First statement, ${whole}`,
    `First statement, ${long}`,
    `First statement, ${short}`,
    `At the start, ${short}`,
  ];
}
const DIRECTIONS: Readonly<Record<FundEntry["direction"], string>> = {
  opening: "Put in by then",
  paid: "You paid",
  received: "You received",
};
/** No entry says more, so every row of the list shortens at one width. The date is not a real one. */
const LONGEST_ENTRY = entryStages("Bought again", ["Wednesday 00 September", "Wed 00 Nov", "00 Nov"]);

const named = (labels: readonly string[], places: readonly number[]): string =>
  `Missing ${places.map((place) => (labels[place] ?? "").toLowerCase()).join(", ")}`;
function missingWords(places: readonly number[]): StagedWords {
  return [named(EXPENSE_LABELS, places), named(EXPENSE_SHORT_LABELS, places)];
}
/** Two of the three daily costs are the most a day can miss, so every day shortens at one width. */
const MOST_MISSING = missingWords([EXPENSE_REQUIRED_INDICES[0], EXPENSE_REQUIRED_INDICES[2]]);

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

type Motion = "" | "leaving" | "new";

function sameItem(before: ActivityItem, after: ActivityItem): boolean {
  // Everything a day says is worked out from its day (activityRows).
  if (before.kind === "day") return after.kind === "day" && before.row.day === after.row.day;
  if (before.kind === "entry") return after.kind === "entry" && before.entry === after.entry;
  return (
    after.kind === "month" &&
    before.group === after.group &&
    before.days === after.days &&
    before.incomplete === after.incomplete &&
    before.total === after.total
  );
}

/** One row of the list. Drawn again only when what it says or its place in a movement changes, not with every press. */
export const ActivityItemRow = memo(
  function ActivityItemRow(props: {
    readonly item: ActivityItem;
    readonly motion: Motion;
    /** The five amounts of a day are drawn: without room for them they are not made at all. */
    readonly columns: boolean;
    readonly onMonth: (month: IsoDate) => void;
  }): JSX.Element {
    const { item, motion, onMonth } = props;
    const place = {
      class: `activity-row${item.kind === "day" ? " activity-day" : ""}${motion === "" ? "" : ` row-${motion}`}`,
      inert: motion === "leaving",
      "aria-hidden": motion === "leaving" ? true : undefined,
    };
    if (item.kind === "entry") {
      const { entry } = item;
      const day = entryDay(entry.date);
      return (
        <ListRow
          {...place}
          icon="portfolio"
          iconTone="accent"
          href={`#fund/${entry.isin}`}
          title={entry.name}
          detail={
            <LengthStages
              words={entry.direction === "opening" ? openingStages(day) : entryStages(EVENTS[entry.action], day)}
              beside={[LONGEST_ENTRY]}
            />
          }
          state={<StatusTag>{DIRECTIONS[entry.direction]}</StatusTag>}
          figure={<Amount cents={entry.cents} />}
        />
      );
    }
    if (item.kind === "month")
      return (
        <ListRow
          {...place}
          icon="expenses"
          onOpen={() => {
            onMonth(item.group);
          }}
          title="Work expenses"
          detail={countOf(item.days, "day")}
          state={
            <StatusTag tone={item.incomplete === 0 ? "done" : "review"}>
              {item.incomplete === 0 ? "Complete" : `${String(item.incomplete)} incomplete`}
            </StatusTag>
          }
          figure={<Amount cents={item.total} />}
        />
      );
    const { row } = item;
    return (
      <ListRow
        {...place}
        title={activityDayLabel(row.day.date)}
        detail={
          row.complete ? (
            `${countOf(row.filledCount, "amount")} of ${String(EXPENSE_LABELS.length)} recorded`
          ) : (
            <LengthStages words={missingWords(row.missing)} beside={[MOST_MISSING]} />
          )
        }
        columns={props.columns && <CategoryCells row={row} />}
        state={
          <StatusTag tone={row.complete ? "done" : "review"}>{row.complete ? "Complete" : "Incomplete"}</StatusTag>
        }
        figure={<Amount cents={row.total} />}
      />
    );
  },
  (before, after) =>
    before.motion === after.motion && before.columns === after.columns && sameItem(before.item, after.item),
);
