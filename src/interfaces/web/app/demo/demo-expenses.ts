import { dayNumber, type IsoDate } from "../../../../core/values/iso-date";
import {
  adjacentWorkday,
  EMPTY_EXPENSE_AMOUNTS,
  expenseWeekday,
  parseExpenseAmounts,
  type ExpenseDay,
} from "../../../../core/expenses/work-expenses";

type Cents = readonly [
  outbound: number | null,
  lunch: number | null,
  inbound: number | null,
  dinner: number | null,
  other: number | null,
];

/** A year and a half of workdays: enough for a year to compare with and for a long list. */
const WORKDAYS = 390;
/** The newest days are always these, so every case a screen has to show is near the top on any date. */
const NEWEST: Readonly<Record<number, Cents | "none">> = {
  2: [0, 0, 0, null, null],
  3: [240, 775, 240, 1200, null],
  4: "none",
  5: [240, 850, null, null, null],
  8: "none",
};
const NEWEST_DAYS = 15;
const LUNCHES = [650, 700, 750, 800, 850, 900, 950, 1050, 1200] as const;
/** Days nobody works, as month and day. */
const HOLIDAYS = new Set(["01-01", "01-06", "04-25", "05-01", "06-02", "12-08", "12-25", "12-26"]);

/** A number from 0 to 99 that is always the same for a date, and another one for every question asked about it. */
function chance(date: IsoDate, question: number): number {
  let mixed = Math.imul(dayNumber(date) + question * 7919, 0x9e3779b1);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b);
  return ((mixed ^ (mixed >>> 13)) >>> 0) % 100;
}

/** Two weeks in August, the days around the new year, a spring week, the holidays, and a day off now and then. */
function isDayOff(date: IsoDate): boolean {
  const day = date.slice(5);
  return (
    HOLIDAYS.has(day) ||
    (day >= "08-08" && day <= "08-22") ||
    day >= "12-24" ||
    day <= "01-05" ||
    (day >= "04-14" && day <= "04-18") ||
    chance(date, 1) < 4
  );
}

/** What an ordinary workday cost: the way there and back, lunch, and now and then a dinner or something else. */
function ordinaryDay(date: IsoDate): Cents {
  // At home there is no way to pay for, mostly on a Friday.
  if (chance(date, 2) < (expenseWeekday(date) === 4 ? 55 : 12)) return [0, 0, 0, null, null];
  const fare = date.slice(5) < "09-01" ? 220 : 240;
  const lunch = chance(date, 3) < 15 ? 0 : (LUNCHES[chance(date, 4) % LUNCHES.length] ?? 0);
  // Something forgotten: the day is there and its way home is not.
  const inbound = chance(date, 5) < 3 ? null : fare;
  const dinner = inbound !== null && chance(date, 6) < 6 ? 1400 + 50 * (chance(date, 7) % 24) : null;
  const other = inbound !== null && chance(date, 8) < 7 ? 250 + 50 * (chance(date, 9) % 30) : null;
  return [fare, lunch, inbound, dinner, other];
}

/** Synthetic examples relative to Today, used only in the explicitly labelled in-memory demo. */
export function demoExpenses(today: IsoDate): readonly ExpenseDay[] {
  const days: ExpenseDay[] = [];
  let date = today;
  for (let index = 0; index < WORKDAYS; index++) {
    const previous = adjacentWorkday(date, -1);
    if (previous === null) break;
    date = previous;
    const fixed = NEWEST[index];
    if (fixed === "none" || (index >= NEWEST_DAYS && isDayOff(date))) continue;
    const amounts = parseExpenseAmounts(fixed ?? ordinaryDay(date)) ?? EMPTY_EXPENSE_AMOUNTS;
    days.push({ date, amounts, revision: `demo:${date}` });
  }
  return days.reverse();
}
