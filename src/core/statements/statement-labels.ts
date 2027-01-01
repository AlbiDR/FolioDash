import {
  type IsoDate,
  formatDateLong,
  formatMonthShort,
  formatMonthYear,
  daysInMonth,
  monthSerial,
  monthStart,
} from "../values/iso-date";

/**
 * The bank's export is a snapshot of the moment it is made. An export taken just
 * after a month ends holds that month's close, so naming it after the month it
 * was made in is misleading, and one taken a little early is still that month's
 * close. This module decides which month each statement belongs to. It reads no
 * money: reporting policy "observed-cash-v1" groups figures by the same months, so a
 * statement's name and the month row it is reported in always agree (owner
 * decision D1, revised 2026-11-29).
 */

/**
 * The window around a month end: the last this-many days of a month and the
 * first this-many days of the next are taken to be that month's close.
 */
export const CLOSE_WINDOW_DAYS = 7;

/** A late export, up to this day of a month, can still close the previous month. */
export const LATE_EXPORT_DAYS = 14;

export type StatementLabelKind =
  /** Dated well inside a month, named after its own month exactly as before. */
  | "unchanged"
  /** Exported in the last days of a month: named after that month, as its close. */
  | "closes-month"
  /** Exported in the first days of a month: named after the previous month it closes. */
  | "closes-previous-month"
  /** An earlier statement of its month, or an early one alone in its month: named by its date, claiming no period. */
  | "date-only";

export interface StatementLabel {
  readonly kind: StatementLabelKind;
  /** For a narrow heading or axis, for example `Oct 26`. */
  readonly short: string;
  /** The same in full, for example `October 2026`, or the whole date where it is named by its date. */
  readonly name: string;
  /** For headings, selectors, accessible names and tables. */
  readonly long: string;
  /** Where the exact date is not already in `short`, for example `exported 1 Nov 2026`. */
  readonly detail: string | null;
}

function dayOf(date: IsoDate): number {
  return Number(date.slice(8, 10));
}

function lastDayOfMonth(date: IsoDate): number {
  return daysInMonth(Number(date.slice(0, 4)), Number(date.slice(5, 7)));
}

interface Membership {
  /** The month serial the statement is reported in. */
  readonly month: number;
  /** True when no later statement belongs to the same month, so this one is its close. */
  readonly last: boolean;
}

/**
 * Decides, in date order, the month each statement belongs to. A statement in the last
 * seven days of a month is that month's close. One in the first seven days belongs to
 * the previous month when that month has no close yet and months would not run
 * backwards; so after a month-end statement, early statements stay in their own month,
 * and after a mid-month one, the next early export becomes that month's close. One on
 * days 8 to 14 belongs to the previous month only when that month has no statement and
 * a later statement closes this month. Everything else belongs to its own month.
 */
function memberships(dates: readonly IsoDate[]): readonly Membership[] {
  const order = dates
    .map((date, index) => ({ date, index }))
    .sort((left, right) => (left.date < right.date ? -1 : left.date > right.date ? 1 : left.index - right.index));
  const months = new Array<number>(dates.length);
  const closed = new Set<number>();
  const members = new Set<number>();
  let latest = Number.NEGATIVE_INFINITY;

  /** True when a later statement would close `month` by the ordinary early/late window. */
  const closesLater = (from: number, month: number): boolean =>
    order.slice(from + 1).some(({ date: later }) => {
      const laterOwn = monthSerial(later);
      const laterDay = dayOf(later);
      if (laterDay <= CLOSE_WINDOW_DAYS) return laterOwn - 1 === month;
      return laterDay > lastDayOfMonth(later) - CLOSE_WINDOW_DAYS && laterOwn === month;
    });

  for (const [position, { date, index }] of order.entries()) {
    const own = monthSerial(date);
    const day = dayOf(date);
    const previous = own - 1;
    const early = day <= CLOSE_WINDOW_DAYS;
    const lateExport = !early && day <= LATE_EXPORT_DAYS && !members.has(previous) && closesLater(position, own);
    let month = own;
    if ((early && !closed.has(previous)) || lateExport) {
      if (latest <= previous) {
        month = previous;
        closed.add(previous);
      }
    } else if (day > lastDayOfMonth(date) - CLOSE_WINDOW_DAYS) closed.add(own);
    months[index] = month;
    members.add(month);
    latest = Math.max(latest, month);
  }
  const lastOf = new Map<number, number>();
  for (const { index } of order) {
    const month = months[index];
    if (month !== undefined) lastOf.set(month, index);
  }
  return dates.map((_, index) => {
    const month = months[index];
    if (month === undefined) throw new Error("A statement has no month.");
    return { month, last: lastOf.get(month) === index };
  });
}

/**
 * Names every statement, in the order given, by the month it belongs to. A month's last
 * statement carries the month's name: as that month's close when exported in its last
 * days or in the next month, otherwise as the month itself. Any earlier statement of the
 * same month, and an early statement that is its month's only one, is named by its date,
 * so no two statements ever share a period name.
 */
export function statementLabels(dates: readonly IsoDate[]): readonly StatementLabel[] {
  return memberships(dates).map(({ month, last }, index) => {
    const date = dates[index];
    if (date === undefined) throw new Error("A statement date is missing.");
    const own = monthSerial(date);
    const day = dayOf(date);
    const target = monthStart(month);
    const dateOnly: StatementLabel = {
      kind: "date-only",
      short: `${String(day)} ${formatMonthShort(date).slice(0, 3)} ${formatMonthShort(date).slice(4)}`,
      name: formatDateLong(date),
      long: `Statement of ${formatDateLong(date)}`,
      detail: null,
    };
    if (!last || target === null) return dateOnly;
    const close = (kind: StatementLabelKind): StatementLabel => ({
      kind,
      short: formatMonthShort(target),
      name: formatMonthYear(target),
      long: `${formatMonthYear(target)} close, exported ${formatDateLong(date)}`,
      detail: `exported ${formatDateLong(date)}`,
    });
    if (month === own - 1) return close("closes-previous-month");
    if (day > lastDayOfMonth(date) - CLOSE_WINDOW_DAYS) return close("closes-month");
    if (day <= CLOSE_WINDOW_DAYS) return dateOnly;
    return {
      kind: "unchanged",
      short: formatMonthShort(date),
      name: formatMonthYear(date),
      long: formatDateLong(date),
      detail: null,
    };
  });
}

/**
 * The month each statement belongs to, as a month serial, in the order given. The single
 * source of month membership for names and for observed-cash-v1 figures.
 */
export function reportingMonths(dates: readonly IsoDate[]): readonly number[] {
  return memberships(dates).map((entry) => entry.month);
}

/**
 * The calendar month each day counts in, as a month serial, where every month is measured to its exact last day (FD-046):
 * its own, whatever month a statement of that day is named after. Only the first statement may close the month before,
 * which has nothing else. The days are in date order, the first statement first; `statements` are the days of them that
 * have a statement, where some have none.
 */
export function calendarMonths(dates: readonly IsoDate[], statements = dates): readonly number[] {
  const opening = reportingMonths(statements)[0];
  return dates.map((date, index) => (index === 0 ? (opening ?? monthSerial(date)) : monthSerial(date)));
}
