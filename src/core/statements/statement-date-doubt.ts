import { type IsoDate, formatDateLong, parseIsoDate, toIsoDate } from "../values/iso-date";
import type { DateCandidate } from "./statement-date";

/**
 * Why a proposed statement date needs the person's word, and the day proposed instead. A bank file saved again carries
 * the day it was saved, and its name is often all that is left of the real one.
 */
export interface DateDoubt {
  readonly reason: "other-day" | "other-month" | "last-saved";
  readonly suggested: IsoDate;
}

const MONTHS: readonly (readonly [english: string, italian: string])[] = [
  ["january", "gennaio"],
  ["february", "febbraio"],
  ["march", "marzo"],
  ["april", "aprile"],
  ["may", "maggio"],
  ["june", "giugno"],
  ["july", "luglio"],
  ["august", "agosto"],
  ["september", "settembre"],
  ["october", "ottobre"],
  ["november", "novembre"],
  ["december", "dicembre"],
];

/** Full dates only: a month without its day or year cannot establish a statement date. Null for none, or for several. */
export function dateInName(name: string): IsoDate | null {
  const dates = [
    ...name.matchAll(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)|(?<!\d)(\d{2})[./-](\d{2})[./-](\d{4})(?!\d)/gu),
  ].map((match) =>
    parseIsoDate(match[1] === undefined ? `${match[6] ?? ""}-${match[5] ?? ""}-${match[4] ?? ""}` : match[0]),
  );
  return dates.length === 1 ? (dates[0] ?? null) : null;
}

/** The one month a name speaks of, in words or as `2026-03`, with its year when it gives one. */
function monthInName(name: string): { readonly month: number; readonly year: number | null } | null {
  const numeric = [...name.matchAll(/(?<!\d)(20\d{2})[-_. ](0[1-9]|1[0-2])(?![\d]|[-_.]\d)/gu)];
  if (numeric.length === 1) return { month: Number(numeric[0]?.[2]), year: Number(numeric[0]?.[1]) };
  const words = new Set(name.toLowerCase().match(/\p{L}+/gu) ?? []);
  const found = MONTHS.flatMap((names, index) => (names.some((word) => words.has(word)) ? [index + 1] : []));
  const [month, ...others] = found;
  if (month === undefined || others.length > 0) return null;
  const years = name.match(/(?<!\d)20\d{2}(?!\d)/gu) ?? [];
  return { month, year: years.length === 1 ? Number(years[0]) : null };
}

function lastDayOf(year: number, month: number): IsoDate | null {
  for (let day = 31; day >= 28; day--) {
    const date = toIsoDate(year, month, day);
    if (date !== null) return date;
  }
  return null;
}

/**
 * Whether the proposed date can be taken without asking. It cannot when a name says another day or month, or when all
 * that is known is when the file was last saved. Facts only: how far apart two dates are is never judged.
 */
export function dateDoubt(candidate: DateCandidate, names: readonly string[]): DateDoubt | null {
  const { date, source } = candidate;
  for (const name of names) {
    const named = dateInName(name);
    if (named !== null) {
      if (named !== date) return { reason: "other-day", suggested: named };
      return null;
    }
  }
  for (const name of names) {
    const said = monthInName(name);
    if (said === null) continue;
    const [year, month] = [Number(date.slice(0, 4)), Number(date.slice(5, 7))];
    if (said.month === month && (said.year ?? year) === year) break;
    const sameYear = lastDayOf(said.year ?? year, said.month);
    // Without a year it is the last such month before the file was made.
    const suggested =
      said.year === null && sameYear !== null && sameYear > date ? lastDayOf(year - 1, said.month) : sameYear;
    if (suggested !== null) return { reason: "other-month", suggested };
  }
  return source === "file-modified" ? { reason: "last-saved", suggested: date } : null;
}

/** What is said about a date that needs the person's word. */
export function dateDoubtText(doubt: DateDoubt, date: IsoDate): string {
  const made = formatDateLong(date);
  if (doubt.reason === "last-saved")
    return `The file does not say when the bank made it. It was last saved on ${made}.`;
  const [, month, year] = formatDateLong(doubt.suggested).split(" ");
  const named = doubt.reason === "other-day" ? formatDateLong(doubt.suggested) : `${month ?? ""} ${year ?? ""}`;
  return `Its name points to ${named}, but the file was made on ${made}.`;
}
