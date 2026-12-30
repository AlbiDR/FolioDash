declare const isoDateBrand: unique symbol;

/**
 * A calendar date without time or time zone, written `YYYY-MM-DD`. This form
 * sorts chronologically as plain text, so storage and ordering never depend on
 * a locale. Spelled months exist only in display functions.
 */
export type IsoDate = string & { readonly [isoDateBrand]: true };

export const MIN_YEAR = 1900;
export const MAX_YEAR = 2999;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;
const BANK_DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/u;
/** The full month names, January first. Display only. */
export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** The three-letter month names, `Jan` first. Display only. */
export const SHORT_MONTH_NAMES: readonly string[] = MONTH_NAMES.map((name) => name.slice(0, 3));

/** Milliseconds in a calendar day, for timestamps built from a day number. */
export const DAY_MILLISECONDS = 86_400_000;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** The number of days in a calendar month; `month` is 1 to 12. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31;
}

function pad(value: number, width: number): string {
  return String(value).padStart(width, "0");
}

/** Builds a date from parts, or returns null when it is not a real calendar date in range. */
export function toIsoDate(year: number, month: number, day: number): IsoDate | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  if (year < MIN_YEAR || year > MAX_YEAR || month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}` as IsoDate;
}

/** Strict `YYYY-MM-DD` only; surrounding spaces are ignored. */
export function parseIsoDate(text: string): IsoDate | null {
  const match = ISO_DATE.exec(text.trim());
  if (!match) return null;
  return toIsoDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** The bank's text form `dd/mm/yyyy`, always day first and zero padded. */
export function parseBankDate(text: string): IsoDate | null {
  const match = BANK_DATE.exec(text.trim());
  if (!match) return null;
  return toIsoDate(Number(match[3]), Number(match[2]), Number(match[1]));
}

// Days from the 1900 spreadsheet epoch to 1970-01-01, and between the 1900 and 1904 systems.
const SERIAL_1900_TO_UNIX_DAYS = 25569;
const SERIAL_1904_OFFSET_DAYS = 1462;
// Serials before 61 touch the spreadsheet's fictitious 29 February 1900.
const FIRST_SUPPORTED_SERIAL_1900 = 61;

/**
 * Converts a whole spreadsheet date serial to a calendar date. A serial with a
 * time-of-day fraction is not a date cell and is rejected.
 */
export function fromSpreadsheetSerial(serial: number, date1904: boolean): IsoDate | null {
  if (!Number.isSafeInteger(serial)) return null;
  const serial1900 = date1904 ? serial + SERIAL_1904_OFFSET_DAYS : serial;
  if (serial1900 < FIRST_SUPPORTED_SERIAL_1900) return null;
  return fromDayNumber(serial1900 - SERIAL_1900_TO_UNIX_DAYS);
}

/** The spreadsheet date number (1900 system, as Google Sheets uses) of a calendar date. The inverse of `fromSpreadsheetSerial`. */
export function toSpreadsheetSerial(date: IsoDate): number {
  return dayNumber(date) + SERIAL_1900_TO_UNIX_DAYS;
}

/** Days since 1970-01-01 in the proleptic Gregorian calendar, with no clock or time-zone dependency. */
export function dayNumber(date: IsoDate): number {
  const { month, day } = parts(date);
  const year = Number(date.slice(0, 4)) - (month <= 2 ? 1 : 0);
  const era = Math.floor(year / 400);
  const yearOfEra = year - era * 400;
  const dayOfYear = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1;
  return era * 146097 + yearOfEra * 365 + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100) + dayOfYear - 719468;
}

/** The UTC timestamp of a date's midnight, for chart time scales. */
export function utcMidnight(date: IsoDate): number {
  return dayNumber(date) * DAY_MILLISECONDS;
}

/** Whole calendar days from `from` to `to`, so a clock change never shifts the count. */
export function daysBetween(from: IsoDate, to: IsoDate): number {
  return dayNumber(to) - dayNumber(from);
}

/** The date `days` calendar days after `date` (before it when negative), or null outside the supported years. */
export function addDays(date: IsoDate, days: number): IsoDate | null {
  return fromDayNumber(dayNumber(date) + days);
}

/** The Monday that starts a date's week. 1970-01-01, day number 0, was a Thursday, three days after a Monday. */
export function mondayOf(date: IsoDate): IsoDate | null {
  const day = dayNumber(date);
  return fromDayNumber(day - ((((day + 3) % 7) + 7) % 7));
}

/** The inverse of `dayNumber`, or null outside the supported years. */
export function fromDayNumber(number: number): IsoDate | null {
  const z = number + 719468;
  const era = Math.floor(z / 146097);
  const dayOfEra = z - era * 146097;
  const yearOfEra = Math.floor(
    (dayOfEra - Math.floor(dayOfEra / 1460) + Math.floor(dayOfEra / 36524) - Math.floor(dayOfEra / 146096)) / 365,
  );
  const dayOfYear = dayOfEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const monthPart = Math.floor((5 * dayOfYear + 2) / 153);
  const day = dayOfYear - Math.floor((153 * monthPart + 2) / 5) + 1;
  const month = monthPart < 10 ? monthPart + 3 : monthPart - 9;
  return toIsoDate(yearOfEra + era * 400 + (month <= 2 ? 1 : 0), month, day);
}

export function compareIsoDates(left: IsoDate, right: IsoDate): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

function parts(date: IsoDate): { year: number; month: number; day: number } {
  return { year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)), day: Number(date.slice(8, 10)) };
}

/** Counts months from year 0, so consecutive months differ by exactly 1 across year ends. */
export function monthSerial(date: IsoDate): number {
  const { year, month } = parts(date);
  return year * 12 + month - 1;
}

/** The first day of the month that `monthSerial` numbered, or null outside the supported years. */
export function monthStart(serial: number): IsoDate | null {
  return toIsoDate(Math.floor(serial / 12), (serial % 12) + 1, 1);
}

/** `YYYY-MM`, for grouping statements by calendar month. */
export function monthKey(date: IsoDate): string {
  return date.slice(0, 7);
}

function monthName(month: number): string {
  // An IsoDate always carries a month from 1 to 12.
  return MONTH_NAMES[month - 1] as string;
}

/** Display only, for example `1 November 2026`. Never parse it back. */
export function formatDateLong(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${String(day)} ${monthName(month)} ${String(year)}`;
}

/** Display only, the one short form for a date outside chart inspection, for example `8 Dec 2026`. No leading zero. */
export function formatDateBrief(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${String(day)} ${monthName(month).slice(0, 3)} ${String(year)}`;
}

/**
 * Display only, the day a chart reads, for example `01 November 2026`. The day always has two digits, so dates read
 * one after another while scrubbing a chart, and listed down a values table, keep their days, months and years aligned.
 */
export function formatDateDigits(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${String(day).padStart(2, "0")} ${monthName(month)} ${String(year)}`;
}

/**
 * The parts of a chart's day, for the fixed slots each is shown in: `01`, `November` or `Nov`, and `2026`. The short
 * month is the first three letters, as in formatDateShort.
 */
export function dateDigitParts(
  date: IsoDate,
  month: "long" | "short" = "long",
): { readonly day: string; readonly month: string; readonly year: string } {
  const named = parts(date);
  const name = monthName(named.month);
  return {
    day: String(named.day).padStart(2, "0"),
    month: month === "long" ? name : name.slice(0, 3),
    year: String(named.year),
  };
}

/** Display only, a chart's day where a full date must fit a narrow reading, for example `01 Nov 2026`. */
export function formatDateShort(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${String(day).padStart(2, "0")} ${monthName(month).slice(0, 3)} ${String(year)}`;
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** Display only, the whole weekday, for example `Friday`. */
export function formatWeekdayLong(date: IsoDate): string {
  const { year, month, day } = parts(date);
  // getUTCDay always returns 0 to 6.
  return WEEKDAY_NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()] as string;
}

/** Display only, the three-letter weekday, for example `Fri`. */
export function formatWeekday(date: IsoDate): string {
  return formatWeekdayLong(date).slice(0, 3);
}

/** Display only, a day and its whole month where the year is clear nearby, for example `28 September`. */
export function formatDayMonthLong(date: IsoDate): string {
  const { month, day } = parts(date);
  return `${String(day)} ${monthName(month)}`;
}

/** Display only, a day inside a week or month already named nearby, for example `Fri 4 Dec`. Day first, no comma. */
export function formatWeekdayDayMonth(date: IsoDate): string {
  const { month, day } = parts(date);
  return `${formatWeekday(date)} ${String(day)} ${monthName(month).slice(0, 3)}`;
}

/** Display only, a single day as a heading, for example `Sun 6 December 2026`. */
export function formatWeekdayDateLong(date: IsoDate): string {
  return `${formatWeekday(date)} ${formatDateLong(date)}`;
}

/** Display only, for example `November 2026`. */
export function formatMonthYear(date: IsoDate): string {
  const { year, month } = parts(date);
  return `${monthName(month)} ${String(year)}`;
}

/** Display only, a day and short month where the year is clear nearby, for example `28 Sep`. */
export function formatDayMonth(date: IsoDate): string {
  const { month, day } = parts(date);
  return `${String(day)} ${monthName(month).slice(0, 3)}`;
}

/** Display only, for a narrow column heading, for example `Nov 26`. */
export function formatMonthShort(date: IsoDate): string {
  const { year, month } = parts(date);
  return `${monthName(month).slice(0, 3)} ${String(year % 100).padStart(2, "0")}`;
}
