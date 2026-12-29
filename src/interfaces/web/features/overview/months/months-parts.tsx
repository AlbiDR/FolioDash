import type { JSX } from "preact";
import { type IsoDate, formatDateBrief, formatDateLong } from "../../../../../core/values/iso-date";
import type { StatementLabel } from "../../../../../core/statements/statement-labels";
import type { StagedWords } from "../../../shared/ui/words/length-stages";
import type { OverviewModel } from "../model/overview-model";

/**
 * A statement named by its date and, where it closes the month before, by that month too: the statement of 1 October
 * closes September, so September's column is the one marked for it.
 */
export function statementName(date: IsoDate, label: StatementLabel | undefined): string {
  return `${formatDateBrief(date)}${closesText(label)}`;
}

/** The same name in its two lengths, for a place with room for the full date. */
export function statementStages(date: IsoDate, label: StatementLabel | undefined): StagedWords {
  return [`${formatDateLong(date)}${closesText(label)}`, statementName(date, label)];
}

function closesText(label: StatementLabel | undefined): string {
  return label?.kind === "closes-previous-month" ? ` · closes ${label.short}` : "";
}

/** A column heading: the short name, with the exact export date for anyone who cannot see it. */
export function StatementHeading(props: {
  readonly label: StatementLabel | undefined;
  readonly date: IsoDate;
}): JSX.Element {
  const { label } = props;
  return label === undefined ? (
    <>{props.date}</>
  ) : (
    <>
      {label.short}
      {label.detail !== null && <span class="visually-hidden">, {label.detail}</span>}
    </>
  );
}

/**
 * Names the statements the comparisons were made against. Calculations follow the actual dates, so say which. The first
 * month says that there are none, so the card keeps its height and the steps under it stay where they are pressed.
 */
export function comparisonNote(month: OverviewModel["months"][number]): string {
  const parts = [
    month.monthlyGain !== null && month.previousDate !== null
      ? `${formatDateLong(month.previousDate)} (month on month)`
      : null,
    month.yearToDateGain !== null && month.yearToDateFrom !== null
      ? `${formatDateLong(month.yearToDateFrom)} (year to date)`
      : null,
    month.yearOverYearGain !== null && month.yearOverYearFrom !== null
      ? `${formatDateLong(month.yearOverYearFrom)} (year on year)`
      : null,
  ].filter((part): part is string => part !== null);
  return parts.length === 0
    ? "There is no earlier month to compare this statement with."
    : `Compared with the statements dated ${parts.join(", ")}.`;
}
