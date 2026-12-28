import { type IsoDate, formatDateLong } from "../../../../../core/values/iso-date";

/** "Between 10 April and 10 May 2026", with both years only where they differ. */
export function betweenDates(from: IsoDate, to: IsoDate): string {
  const year = ` ${from.slice(0, 4)}`;
  const start = to.startsWith(from.slice(0, 4)) ? formatDateLong(from).replace(year, "") : formatDateLong(from);
  return `Between ${start} and ${formatDateLong(to)}`;
}
