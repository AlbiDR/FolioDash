import { type IsoDate, parseIsoDate } from "../../core/values/iso-date";

/** Calendar months in a row that no statement is from, between two that have one. */
export interface MissingMonths {
  /** The last day of the first and of the last of them. */
  readonly from: IsoDate;
  readonly to: IsoDate;
}

const MONTHS = 12;
const monthOf = (date: IsoDate): number => Number(date.slice(0, 4)) * MONTHS + Number(date.slice(5, 7)) - 1;

function lastDay(month: number): IsoDate | null {
  // Day zero of the next month is the last day of this one.
  const day = new Date(Date.UTC(Math.floor(month / MONTHS), (month % MONTHS) + 1, 0));
  return parseIsoDate(day.toISOString().slice(0, 10));
}

/** What is missing between the first and the last of these days, oldest first. Nobody has to fill it. */
export function missingMonths(dates: readonly IsoDate[]): readonly MissingMonths[] {
  const months = [...new Set(dates.map(monthOf))].toSorted((one, other) => one - other);
  return months.flatMap((month, index) => {
    const next = months[index + 1];
    if (next === undefined || next === month + 1) return [];
    const [from, to] = [lastDay(month + 1), lastDay(next - 1)];
    return from === null || to === null ? [] : [{ from, to }];
  });
}
