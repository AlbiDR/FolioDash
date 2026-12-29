import {
  compareIsoDates,
  formatDateLong,
  formatMonthYear,
  formatWeekdayDayMonth,
  monthKey,
  type IsoDate,
} from "../../../../core/values/iso-date";
import { groupBy, optionOf } from "../../../../core/values/collections";
import { formatEuro, type EuroCents } from "../../../../core/values/money";
import { THOUSANDS_MARK } from "../../../../core/values/signs";
import {
  EXPENSE_LABELS,
  expenseEntryStatus,
  expenseTotals,
  sumExpenseAmounts,
  weekDates,
  type ExpenseDay,
  type ExpenseTotals,
} from "../../../../core/expenses/work-expenses";

/** Presentation projection of recorded expense days. Every amount and total comes from the canonical expense model. */

export const ACTIVITY_STATUSES = ["all", "complete", "partial"] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export const ACTIVITY_SORTS = ["newest", "oldest", "largest"] as const;
export type ActivitySort = (typeof ACTIVITY_SORTS)[number];

export interface ActivityOptions {
  readonly status: ActivityStatus;
  /** `YYYY-MM`, or an empty string for any month. */
  readonly month: string;
  readonly query: string;
  readonly sort: ActivitySort;
  /**
   * Amounts are hidden on screen. The search then matches dates and categories only, and Largest first lists the newest
   * first, so neither a typed number nor the order can tell what a hidden total is.
   */
  readonly amountsHidden: boolean;
}

export interface ActivityRow {
  readonly day: ExpenseDay;
  /** Sum of the known amounts, or null when the sum cannot be represented exactly. */
  readonly total: EuroCents | null;
  readonly complete: boolean;
  readonly filledCount: number;
  readonly missingLabels: readonly string[];
}

export interface ActivityWeek {
  readonly start: IsoDate;
  readonly rows: readonly ActivityRow[];
}

export interface ActivityMonth {
  readonly key: string;
  readonly label: string;
}

/** The app's one day-first form, the same as Expenses: `Fri 4 Dec`. */
export function activityDayLabel(date: IsoDate): string {
  return formatWeekdayDayMonth(date);
}

export function categoryLabel(index: number): string {
  return EXPENSE_LABELS[index] ?? "";
}

export function parseActivityStatus(value: string): ActivityStatus {
  return optionOf(ACTIVITY_STATUSES, value) ?? "all";
}

export function parseActivitySort(value: string): ActivitySort {
  return optionOf(ACTIVITY_SORTS, value) ?? "newest";
}

type EntryStatus = ReturnType<typeof expenseEntryStatus>;

/** A day is activity only when at least one category has a recorded amount; an unentered day is not a record. */
function recordedEntries(
  days: readonly ExpenseDay[],
): readonly { readonly day: ExpenseDay; readonly status: EntryStatus }[] {
  return days.flatMap((day) => {
    const status = expenseEntryStatus(day.amounts);
    return status.filled > 0 ? [{ day, status }] : [];
  });
}

export function recordedDays(days: readonly ExpenseDay[]): readonly ExpenseDay[] {
  return recordedEntries(days).map((entry) => entry.day);
}

/** Months that have recorded activity, newest first. */
export function activityMonths(days: readonly ExpenseDay[]): readonly ActivityMonth[] {
  const firstDate = new Map<string, IsoDate>();
  for (const day of recordedDays(days)) {
    const key = monthKey(day.date);
    if (!firstDate.has(key)) firstDate.set(key, day.date);
  }
  return [...firstDate]
    .sort(([left], [right]) => right.localeCompare(left))
    .map(([key, date]) => ({ key, label: formatMonthYear(date) }));
}

/**
 * An amount is found as it is shown (`1˙234,56`) and however it is typed: with a comma or a point for the cents, and
 * with its thousands unmarked (`1234`), spaced (`1 234`) or marked as elsewhere (`1.234`).
 */
function matchesAmount(total: EuroCents, query: string): boolean {
  const shown = formatEuro(total);
  const plain = shown.replaceAll(THOUSANDS_MARK, "");
  const typed = query.replace(/(?<=\d)[\s\u02d9](?=\d)/gu, "");
  // Thousands typed with points are matched against the same amount written with points.
  if (shown.replaceAll(THOUSANDS_MARK, ".").includes(typed)) return true;
  return [typed, typed.replace(".", ",")].some((as) => plain.includes(as));
}

function matchesQuery(row: ActivityRow, query: string, amountsHidden: boolean): boolean {
  if (query === "") return true;
  if (row.day.date.includes(query)) return true;
  if (activityDayLabel(row.day.date).toLowerCase().includes(query)) return true;
  if (formatDateLong(row.day.date).toLowerCase().includes(query)) return true;
  if (!amountsHidden && row.total !== null && matchesAmount(row.total, query)) return true;
  return row.day.amounts.some((amount, index) => amount !== null && categoryLabel(index).toLowerCase().includes(query));
}

/** The order the list really takes: by size only while the sizes can be seen. */
export function shownSort(sort: ActivitySort, amountsHidden: boolean): ActivitySort {
  return amountsHidden && sort === "largest" ? "newest" : sort;
}

function compareRows(sort: ActivitySort): (left: ActivityRow, right: ActivityRow) => number {
  if (sort === "oldest") return (left, right) => compareIsoDates(left.day.date, right.day.date);
  if (sort === "largest") {
    // Unknown totals sort last; equal totals keep the newest day first.
    return (left, right) => (right.total ?? -1) - (left.total ?? -1) || compareIsoDates(right.day.date, left.day.date);
  }
  return (left, right) => compareIsoDates(right.day.date, left.day.date);
}

/** Filters and sorts the recorded days. Missing categories are reported, never filled in. */
export function activityRows(days: readonly ExpenseDay[], options: ActivityOptions): readonly ActivityRow[] {
  const query = options.query.trim().toLowerCase();
  const rows = recordedEntries(days).flatMap(({ day, status }): ActivityRow[] => {
    if (options.status === "complete" && !status.complete) return [];
    if (options.status === "partial" && !status.partial) return [];
    if (options.month !== "" && monthKey(day.date) !== options.month) return [];
    const row: ActivityRow = {
      day,
      total: sumExpenseAmounts(day.amounts),
      complete: status.complete,
      filledCount: status.filled,
      missingLabels: status.missingRequired.map(categoryLabel),
    };
    return matchesQuery(row, query, options.amountsHidden) ? [row] : [];
  });
  return rows.sort(compareRows(shownSort(options.sort, options.amountsHidden)));
}

/** Groups rows by their Monday, in the order the rows already have, so the chosen sort carries into the groups. */
export function activityWeeks(rows: readonly ActivityRow[]): readonly ActivityWeek[] {
  const weeks = groupBy(rows, (row) => weekDates(row.day.date)[0] ?? row.day.date);
  return [...weeks].map(([start, weekRows]) => ({ start, rows: weekRows }));
}

/** The days the screen reads: the synthetic sample while signed out, otherwise the person's own recorded days. */
export function activityDaysFor(
  signedOut: boolean,
  sample: readonly ExpenseDay[],
  own: readonly ExpenseDay[],
): readonly ExpenseDay[] {
  return signedOut ? sample : own;
}

/** The figures under "In this view": the canonical totals of the shown days, with partial days counted apart. */
export function activityTotals(rows: readonly ActivityRow[]): ExpenseTotals {
  return expenseTotals(rows.map((row) => row.day));
}
