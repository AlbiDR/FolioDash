import { type IsoDate, toIsoDate } from "../../../../core/values/iso-date";

/** The person's own calendar date for an instant, in this browser's time zone, or null outside the supported years. */
export function browserLocalDate(milliseconds: number): IsoDate | null {
  const moment = new Date(milliseconds);
  return toIsoDate(moment.getFullYear(), moment.getMonth() + 1, moment.getDate());
}

/** Today on this device. A clock outside the supported years is refused rather than guessed. */
export function deviceToday(milliseconds: number): IsoDate {
  const today = browserLocalDate(milliseconds);
  if (today === null) throw new Error("The device date is outside the supported range.");
  return today;
}
