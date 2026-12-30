import { expenseEntryStatus, weekDates, type ExpenseDay } from "../../../../core/expenses/work-expenses";
import type { FundEntry } from "../../../../core/portfolio/entries/fund-entries";
import { groupBy, optionOf } from "../../../../core/values/collections";
import {
  compareIsoDates,
  formatMonthYear,
  monthKey,
  monthSerial,
  monthStart,
  type IsoDate,
} from "../../../../core/values/iso-date";
import type { EuroCents } from "../../../../core/values/money";
import type { StagedWords } from "../../shared/ui/words/length-stages";
import {
  activityDayStages,
  activityRows,
  activityTotals,
  matchesAmount,
  matchesDate,
  shownSort,
  type ActivityOptions,
  type ActivityRow,
  type ActivitySort,
} from "./activity-model";

/** The list of Activity: money in and out of the funds, and work expenses, together or one of them. */

export const ACTIVITY_SHOWS = ["all", "portfolio", "expenses"] as const;
export type ActivityShow = (typeof ACTIVITY_SHOWS)[number];

export function parseActivityShow(value: string): ActivityShow {
  return optionOf(ACTIVITY_SHOWS, value) ?? "all";
}

interface Listed {
  readonly key: string;
  /** The first day of the group it stands in: its month, or for a single day of expenses its week. */
  readonly group: IsoDate;
}
export type ActivityItem =
  | (Listed & { readonly kind: "day"; readonly row: ActivityRow })
  | (Listed & { readonly kind: "entry"; readonly entry: FundEntry })
  /** The expenses of one month as one row, so that they do not bury the few entries of the funds. */
  | (Listed & {
      readonly kind: "month";
      readonly days: number;
      readonly incomplete: number;
      readonly total: EuroCents | null;
    });

export interface ActivityGroup {
  readonly start: IsoDate;
  readonly title: StagedWords;
  readonly items: readonly ActivityItem[];
}

export interface ActivityQuery extends ActivityOptions {
  readonly show: ActivityShow;
}

export interface ActivityList {
  readonly items: readonly ActivityItem[];
  /** What the listed rows stand for, which "In this view" adds up. */
  readonly rows: readonly ActivityRow[];
  readonly entries: readonly FundEntry[];
}

/** By size only where the rows are of one kind: a month of expenses and one purchase are not two sizes of one thing. */
export function listSort(options: Pick<ActivityQuery, "show" | "sort" | "amountsHidden">): ActivitySort {
  return shownSort(options.sort, options.amountsHidden || options.show === "all");
}

function startOfMonth(date: IsoDate): IsoDate {
  return monthStart(monthSerial(date)) ?? date;
}

function foundEntries(entries: readonly FundEntry[], options: ActivityQuery): readonly FundEntry[] {
  const query = options.query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (options.month !== "" && monthKey(entry.month) !== options.month) return false;
    if (query === "" || matchesDate(entry.date, query)) return true;
    if ([entry.name, entry.isin, formatMonthYear(entry.month)].some((text) => text.toLowerCase().includes(query)))
      return true;
    return !options.amountsHidden && matchesAmount(entry.cents, query);
  });
}

function sortedEntries(entries: readonly FundEntry[], sort: ActivitySort): readonly FundEntry[] {
  // The funds of one statement keep the order of the ledger, whichever way the dates run.
  return [...entries].sort((left, right) =>
    sort === "oldest"
      ? compareIsoDates(left.date, right.date)
      : (sort === "largest" ? right.cents - left.cents : 0) || compareIsoDates(right.date, left.date),
  );
}

function entryItem(entry: FundEntry): ActivityItem {
  return { kind: "entry", key: `${entry.date} ${entry.isin} ${entry.direction}`, group: entry.month, entry };
}

function monthItems(rows: readonly ActivityRow[]): readonly ActivityItem[] {
  return [...groupBy(rows, (row) => startOfMonth(row.day.date))].map(([group, inMonth]): ActivityItem => {
    const totals = activityTotals(inMonth);
    return {
      kind: "month",
      key: `expenses ${group}`,
      group,
      days: inMonth.length,
      incomplete: totals.partialDays,
      total: totals.total,
    };
  });
}

/** What the page lists for the choices above it. Search and month reach both kinds; a day's status only its own list. */
export function activityList(
  days: readonly ExpenseDay[],
  entries: readonly FundEntry[],
  options: ActivityQuery,
): ActivityList {
  const { show } = options;
  const sort = listSort(options);
  const rows =
    show === "portfolio"
      ? []
      : activityRows(days, { ...options, sort, status: show === "all" ? "all" : options.status });
  const found = show === "expenses" ? [] : sortedEntries(foundEntries(entries, options), sort);
  if (show === "expenses") {
    const items = rows.map((row): ActivityItem => {
      const { date } = row.day;
      return { kind: "day", key: date, group: weekDates(date)[0] ?? date, row };
    });
    return { items, rows, entries: found };
  }
  const items = [...found.map(entryItem), ...monthItems(rows)];
  if (show === "all")
    // Stable, so in each month the funds come first and its expenses close it.
    items.sort((left, right) => (sort === "oldest" ? 1 : -1) * compareIsoDates(left.group, right.group));
  return { items, rows, entries: found };
}

function weekStages(start: IsoDate): StagedWords {
  const [long, short] = activityDayStages(start);
  return [`Week of ${long}`, `Week of ${short}`];
}

/** The items under their week or month, in the order they already have, so the chosen sort carries into the groups. */
export function activityGroups(items: readonly ActivityItem[]): readonly ActivityGroup[] {
  return [...groupBy(items, (item) => item.group)].map(([start, inGroup]) => ({
    start,
    title: inGroup[0]?.kind === "day" ? weekStages(start) : formatMonthYear(start),
    items: inGroup,
  }));
}

/** The months that hold something of what is shown, newest first. */
export function activityMonths(
  days: readonly ExpenseDay[],
  entries: readonly FundEntry[],
  show: ActivityShow,
): readonly { readonly key: string; readonly label: string }[] {
  const starts = new Set([
    ...(show === "portfolio" ? [] : days.filter((day) => expenseEntryStatus(day.amounts).filled > 0)).map((day) =>
      startOfMonth(day.date),
    ),
    ...(show === "expenses" ? [] : entries).map((entry) => entry.month),
  ]);
  return [...starts]
    .sort((left, right) => compareIsoDates(right, left))
    .map((start) => ({ key: monthKey(start), label: formatMonthYear(start) }));
}
