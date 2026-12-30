import type { JSX } from "preact";
import { formatWeekday, formatWeekdayDayMonth, type IsoDate } from "../../../../core/values/iso-date";
import {
  EXPENSE_LABELS,
  EXPENSE_OPTIONAL_INDICES,
  EXPENSE_REQUIRED_INDICES,
  EXPENSE_SHORT_LABELS,
  type expenseDayKind,
} from "../../../../core/expenses/work-expenses";
import { countOf } from "../../presentation/count-text";
import { Amount } from "../../presentation/privacy/privacy";
import { weekDayStages } from "../../presentation/figures/staged-date";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";

export function weekdayLabel(date: IsoDate): string {
  return formatWeekday(date);
}

export function workdayLabel(date: IsoDate): string {
  return formatWeekdayDayMonth(date);
}

/**
 * A day of the week. A row says it in stages, the whole day where it fits; a phone's tile sets the number large under the
 * weekday. Only one of the two is ever drawn (day-rows.css).
 */
export function ShortDate(props: {
  readonly date: IsoDate;
  /** The days it stands with, which change length together. */
  readonly week: readonly IsoDate[];
}): JSX.Element {
  return (
    <>
      <span class="day-row-whole">
        <LengthStages words={weekDayStages(props.date)} beside={props.week.map(weekDayStages)} />
      </span>
      <span class="day-row-tile">
        <span class="day-row-weekday">{weekdayLabel(props.date)}</span>{" "}
        <span class="day-row-number">{String(Number(props.date.slice(8)))}</span>
      </span>
    </>
  );
}

/** The commutes, the only categories with a shorter name that says the same. The longest is the one a group reserves. */
export const COMMUTE_WORDS: readonly StagedWords[] = [0, 2].map((index) => [
  EXPENSE_LABELS[index] ?? "",
  EXPENSE_SHORT_LABELS[index] ?? "",
]);
export function commuteWords(index: number): StagedWords | null {
  return index === 0 ? (COMMUTE_WORDS[0] ?? null) : index === 2 ? (COMMUTE_WORDS[1] ?? null) : null;
}

/** What a day with costs left to enter says, in stages; the words before the mark are the first to go. */
export function missingCostWords(missing: number): StagedWords {
  const daily = `${countOf(missing, "daily cost", "daily costs")} missing`;
  return [`${labelFor("partial")} · ${daily}`, daily, `${countOf(missing, "cost")} missing`];
}

export function labelFor(kind: ReturnType<typeof expenseDayKind>): string {
  switch (kind) {
    case "complete":
      return "Complete";
    case "partial":
      return "Incomplete";
    case "no-work":
      return "No onsite work";
    case "future":
      return "Future date";
    case "outside-history":
      return "Before tracking";
    case "weekend":
      return "Weekend";
    default:
      return "Not entered";
  }
}

/**
 * The tone of a day's state, the same in the day's heading, the week and the list of entries: settled when recorded,
 * needing the person when costs are missing or two versions disagree, a ring when nothing can be there yet.
 */
export function dayTone(
  kind: ReturnType<typeof expenseDayKind>,
  needsReview: boolean,
): "done" | "review" | "open" | "quiet" {
  if (needsReview || kind === "partial") return "review";
  if (kind === "complete") return "done";
  return "open";
}

/** The week list has less room than the day heading, so its states are one word where they can be. */
export function weekLabelFor(kind: ReturnType<typeof expenseDayKind>): string {
  switch (kind) {
    case "complete":
      return "Complete";
    case "no-work":
      return "No onsite work";
    case "not-entered":
      return "Not entered";
    default:
      return labelFor(kind);
  }
}

// A public maximum value sets one intrinsic wrapping footprint in both privacy states. It never measures or
// copies an actual private figure. Annual figures reserve the largest safe amount; amounts that sit in a row with
// a label (a day, a week, an average) reserve a shorter public maximum, so the label keeps its room.
const EXPENSE_AMOUNT_RESERVE = "90˙071˙992˙547˙409,91€";
const EXPENSE_AMOUNT_COMPACT_RESERVE = "999˙999,99€";
export function ExpenseAmount(props: Parameters<typeof Amount>[0] & { readonly compact?: boolean }): JSX.Element {
  const { compact, ...amount } = props;
  return (
    <span class={compact === true ? "expense-money expense-money-compact" : "expense-money"}>
      <span class="expense-money-space" aria-hidden="true">
        {compact === true ? EXPENSE_AMOUNT_COMPACT_RESERVE : EXPENSE_AMOUNT_RESERVE}
      </span>
      <Amount {...amount} />
    </span>
  );
}

/**
 * A cost category's colour class, by its role and not by its size, so a category keeps its colour in every year and
 * view: the daily essentials (core's required costs) take steps of the accent, and the optional work costs take
 * neutral steps, as the form groups them.
 */
export function categoryToneClass(index: number): string {
  const essential = EXPENSE_REQUIRED_INDICES.findIndex((field) => field === index);
  if (essential >= 0) return `expense-tone expense-essential-${String(essential)}`;
  const optional = EXPENSE_OPTIONAL_INDICES.findIndex((field) => field === index);
  return `expense-tone expense-optional-${String(Math.max(0, optional))}`;
}
