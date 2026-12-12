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
 * Monthly statements like `statementDates`, with two more early in each of the last `denseMonths` months (the 1st and
 * the 8th), so the history shows what a month with several statements looks like and the point step is offered. The
 * last `everyOtherDayMonths` of those months hold a statement every second day instead (the 1st, 3rd, 5th and so on up
 * to the 13th), the habit of someone who records often, so Daily, Weekly and Monthly give three different charts. Each
 * entry says how many months it is into the history, for `ledgerFor`.
 */
export function denseRecentDates(
  count: number,
  firstYear: number,
  denseMonths: number,
  everyOtherDayMonths = 0,
): { dates: IsoDate[]; months: number[] } {
  const monthly = statementDates(count, firstYear);
  const entries: { date: IsoDate; month: number }[] = [];
  monthly.forEach((date, index) => {
    if (index >= count - denseMonths) {
      const frequent = index >= count - everyOtherDayMonths;
      for (const day of frequent ? [1, 3, 5, 7, 9, 11, 13] : [1, 8]) {
        const early = toIsoDate(firstYear + Math.floor(index / 12), (index % 12) + 1, day);
        if (early === null) throw new Error("demo date out of range");
        entries.push({ date: early, month: index + (day - 15) / 30.4 });
      }
    }
    entries.push({ date, month: index });
  });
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
