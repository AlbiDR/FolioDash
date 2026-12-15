// The invented work-expense history behind the Expenses mockups. Every figure in the pictures (the week total, the year
// total, the averages, the projection, the category split and the record rows) is derived here from one table of days, so
// the picture cannot disagree with itself. Dates sit on the demo's calendar (today is Tuesday 15 December 2026); the
// amounts are invented and match no real person's costs.

import { eur } from "../portfolio-mockup-data.ts";

/** The five cost fields, in the app's order. The first three are the daily essentials. */
export const FIELDS = ["Outbound commute", "Lunch", "Inbound commute", "Dinner", "Other expenses"] as const;
export const SHORT_FIELDS = ["Outbound", "Lunch", "Inbound", "Dinner", "Other"] as const;

type Cents = number | null;
export interface Day {
  /** Short label as the record shows it, newest first. */
  readonly date: string;
  readonly weekday: string;
  readonly amounts: readonly [Cents, Cents, Cents, Cents, Cents];
}

/** Thirteen recorded days, newest first. 7 December is missing its inbound commute, so it is the one incomplete day. */
export const DAYS: readonly Day[] = [
  { date: "14 December 2026", weekday: "Mon", amounts: [400, 500, 280, null, null] },
  { date: "11 December 2026", weekday: "Fri", amounts: [400, 525, 280, null, null] },
  { date: "10 December 2026", weekday: "Thu", amounts: [0, 0, 0, null, null] },
  { date: "9 December 2026", weekday: "Wed", amounts: [400, 500, 280, 1200, 75] },
  { date: "7 December 2026", weekday: "Mon", amounts: [400, 690, null, null, null] },
  { date: "4 December 2026", weekday: "Fri", amounts: [400, 520, 280, null, null] },
  { date: "3 December 2026", weekday: "Thu", amounts: [400, 500, 280, null, null] },
  { date: "2 December 2026", weekday: "Wed", amounts: [400, 540, 280, null, null] },
  { date: "1 December 2026", weekday: "Tue", amounts: [400, 500, 280, 1400, null] },
  { date: "30 November 2026", weekday: "Mon", amounts: [400, 500, 280, null, null] },
  { date: "27 November 2026", weekday: "Fri", amounts: [400, 480, 280, null, null] },
  { date: "26 November 2026", weekday: "Thu", amounts: [400, 500, 280, null, null] },
  { date: "25 November 2026", weekday: "Wed", amounts: [400, 525, 280, null, 350] },
];

/** The day being recorded in the pictures: Tuesday 15 December, typed but not yet saved. */
export const DRAFT: readonly [Cents, Cents, Cents, Cents, Cents] = [400, 550, 280, null, null];

const sum = (amounts: readonly Cents[]): number => amounts.reduce<number>((total, value) => total + (value ?? 0), 0);
/** A day is complete when every daily essential is filled, or when an optional cost is (the app's rule). */
export const isComplete = (day: Day): boolean =>
  day.amounts.slice(0, 3).every((value) => value !== null) || day.amounts.slice(3).some((value) => value !== null);
export const dayTotal = (day: Day): number => sum(day.amounts);
export const isZeroCost = (day: Day): boolean => isComplete(day) && dayTotal(day) === 0;

const complete = DAYS.filter(isComplete);
/** The one completed eligible week: 30 November to 4 December, all five days complete. */
const ELIGIBLE_WEEK = ["30 November 2026", "1 December 2026", "2 December 2026", "3 December 2026", "4 December 2026"];

export const YEAR = {
  total: sum(DAYS.map(dayTotal)),
  recordedDays: DAYS.length,
  incompleteDays: DAYS.length - complete.length,
  completeDays: complete.length,
  /** Daily average over complete days only, zero-cost days included, in cents (unrounded). */
  daily: sum(complete.map(dayTotal)) / complete.length,
  weekly: sum(DAYS.filter((day) => ELIGIBLE_WEEK.includes(day.date)).map(dayTotal)),
  categories: FIELDS.map((_, index) => sum(DAYS.map((day) => day.amounts[index] ?? null))),
} as const;
export const PROJECTION = Math.round(YEAR.daily * 261);
/** The other year in the year strip. Invented and not derived: it only shows what the strip looks like with history. */
export const PREVIOUS_YEAR_TOTAL = 247437;

/** This week, 14 to 18 December: Monday recorded, Tuesday being typed, the rest still ahead. */
export const WEEK = [
  { label: "Mon 14", state: "Recorded" as const, cents: dayTotal(DAYS[0] as Day) },
  { label: "Tue 15", state: "Not entered" as const, cents: null },
  { label: "Wed 16", state: "Future date" as const, cents: null },
  { label: "Thu 17", state: "Future date" as const, cents: null },
  { label: "Fri 18", state: "Future date" as const, cents: null },
];
export const WEEK_TOTAL = sum(WEEK.map((day) => day.cents));

export const money = (cents: number): string => eur(cents / 100);
/** "1 incomplete daily cost" style detail for an incomplete day. */
export function missingText(day: Day): string {
  const missing = day.amounts.slice(0, 3).filter((value) => value === null).length;
  return `Needs review · ${String(missing)} daily cost${missing === 1 ? "" : "s"} missing`;
}
