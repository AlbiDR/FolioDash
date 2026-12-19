import { type IsoDate, fromSpreadsheetSerial, toIsoDate, toSpreadsheetSerial } from "../../../../core/values/iso-date";

/** One statement on the 15th of each month, `count` months from January of `firstYear`. */
export function statementDates(count: number, firstYear: number): IsoDate[] {
  return Array.from({ length: count }, (_, index) => {
    const date = toIsoDate(firstYear + Math.floor(index / 12), (index % 12) + 1, 15);
    if (date === null) throw new Error("demo date out of range");
    return date;
  });
}

/**
 * Zero to `mostExtra` (three by default) extra days (never the 15th) in a month, picked by a fixed hash of the month so the demo looks irregular
 * and is identical on every load. Returned in order, so the entries stay chronological around the 15th.
 */
function scatteredDays(monthIndex: number, mostExtra = 3): number[] {
  let seed = (Math.imul(monthIndex + 1, 2654435761) ^ 0x9e3779b9) >>> 0;
  const next = (): number => {
    seed = (Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x7f4a7c15) >>> 0;
    return seed;
  };
  const count = next() % (mostExtra + 1);
  const days = new Set<number>();
  while (days.size < count) {
    const day = 1 + (next() % 28);
    if (day !== 15) days.add(day);
  }
  return [...days].sort((a, b) => a - b);
}

/** How irregular the earlier months of `denseRecentDates` are. */
export interface DateTexture {
  /** The most extra days a month can hold besides the 15th, picked by a fixed hash of the month. Three when omitted. */
  readonly mostScattered?: number;
  /** A run of months, by position, that hold a statement every week instead of scattered days. */
  readonly weeklyFrom?: number;
  readonly weeklyUntil?: number;
}

/**
 * Monthly statements like `statementDates`, with a few scattered extra days in the earlier months, and two more early in each of the last `denseMonths` months (the 1st and
 * the 8th), so the history shows what a month with several statements looks like and the point step is offered. The
 * last `everyOtherDayMonths` of those months hold a statement every second day instead (the 1st, 3rd, 5th and so on up
 * to the 13th), the habit of someone who records often, so Daily, Weekly and Monthly give three different charts. A
 * `texture` can scatter more days and add a weekly stretch. Each entry says how many months it is into the history, for `ledgerFor`.
 */
export function denseRecentDates(
  count: number,
  firstYear: number,
  denseMonths: number,
  everyOtherDayMonths = 0,
  texture: DateTexture = {},
): { dates: IsoDate[]; months: number[] } {
  const { mostScattered = 3, weeklyFrom, weeklyUntil } = texture;
  const monthly = statementDates(count, firstYear);
  const entries: { date: IsoDate; month: number }[] = [];
  const addDay = (index: number, day: number): void => {
    const extra = toIsoDate(firstYear + Math.floor(index / 12), (index % 12) + 1, day);
    // A day that does not exist in a short month (the 29th of a non-leap February) is simply skipped.
    if (extra !== null) entries.push({ date: extra, month: index + (day - 15) / 30.4 });
  };
  monthly.forEach((date, index) => {
    const weekly = weeklyFrom !== undefined && index >= weeklyFrom && index <= (weeklyUntil ?? weeklyFrom);
    if (index < count - denseMonths) {
      for (const day of weekly ? [1, 8, 22, 29] : scatteredDays(index, mostScattered)) addDay(index, day);
    }
    if (index >= count - denseMonths) {
      const frequent = index >= count - everyOtherDayMonths;
      for (const day of frequent ? [1, 3, 5, 7, 9, 11, 13] : [1, 8]) addDay(index, day);
    }
    entries.push({ date, month: index });
  });
  entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { dates: entries.map((entry) => entry.date), months: entries.map((entry) => entry.month) };
}

/** A statement every seven days from a Friday, so most months hold four or five and the chart's point interval is a choice. */
export function weeklyDates(count: number): IsoDate[] {
  const first = toIsoDate(2025, 1, 3);
  if (first === null) throw new Error("demo date out of range");
  return Array.from({ length: count }, (_, index) => {
    const date = fromSpreadsheetSerial(toSpreadsheetSerial(first) + index * 7, false);
    if (date === null) throw new Error("demo date out of range");
    return date;
  });
}
