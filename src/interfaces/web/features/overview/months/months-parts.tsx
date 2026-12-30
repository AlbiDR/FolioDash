import type { JSX } from "preact";
import { type IsoDate, MONTH_NAMES, formatDateBrief, formatDateLong } from "../../../../../core/values/iso-date";
import type { StatementLabel } from "../../../../../core/statements/statement-labels";
import { LengthStages, type StagedWords } from "../../../shared/ui/words/length-stages";
import type { OverviewModel } from "../model/overview-model";

/**
 * A statement named by its date and, where it closes the month before, by that month too: the statement of 1 October
 * closes September, so September's column is the one marked for it.
 */
export function statementName(date: IsoDate, label: StatementLabel | undefined): string {
  return `${formatDateBrief(date)}${closesText(date, label, 3)}`;
}

/** The same name in its two lengths, for a place with room for the full date. */
export function statementStages(date: IsoDate, label: StatementLabel | undefined): StagedWords {
  return [`${formatDateLong(date)}${closesText(date, label)}`, statementName(date, label)];
}

/** The month before the date, which needs no year of its own beside it. */
function closesText(date: IsoDate, label: StatementLabel | undefined, letters?: number): string {
  if (label?.kind !== "closes-previous-month") return "";
  return ` · closes ${(MONTH_NAMES[(Number(date.slice(5, 7)) + 10) % 12] ?? "").slice(0, letters)}`;
}

/** No month is wider, so the columns change length together. A statement named by its date may shorten before them. */
const WIDEST_MONTH: readonly StagedWords[] = [["September 0000", "Sep 00"]];

/** A column heading: the statement's name, with the exact export date for anyone who cannot see it. */
export function StatementHeading(props: {
  readonly label: StatementLabel | undefined;
  readonly date: IsoDate;
}): JSX.Element {
  const { label } = props;
  return label === undefined ? (
    <>{props.date}</>
  ) : (
    <>
      <LengthStages words={[label.name, label.short]} beside={WIDEST_MONTH} />
      {label.detail !== null && <span class="visually-hidden">, {label.detail}</span>}
    </>
  );
}

/**
 * Names the statements the comparisons were made against, each once. Calculations follow the actual dates, so say which.
 * The first month says that there are none, so the card keeps its height and the steps under it stay where they are pressed.
 */
export function comparisonNote(month: OverviewModel["months"][number]): string {
  const changes = [
    { name: "month on month", gain: month.monthlyGain, from: month.previousDate },
    { name: "year to date", gain: month.yearToDateGain, from: month.yearToDateFrom },
    { name: "year on year", gain: month.yearOverYearGain, from: month.yearOverYearFrom },
  ];
  const names = new Map<IsoDate, string[]>();
  for (const { name, gain, from } of changes)
    if (gain !== null && from !== null) names.set(from, [...(names.get(from) ?? []), name]);
  return names.size === 0
    ? "There is no earlier month to compare this statement with."
    : `Compared with the statements dated ${[...names].map(([date, of]) => `${formatDateLong(date)} (${of.join(" and ")})`).join(", ")}.`;
}

/** What makes a change's figures look wrong when they are right: the same figure twice, or two opposite signs. */
export function comparisonHints(month: OverviewModel["months"][number]): readonly string[] {
  const { monthlyGain, yearToDateGain, yearOverYearGain } = month;
  const compared = [monthlyGain, yearToDateGain, yearOverYearGain].some((gain) => gain !== null);
  const sameYears =
    yearToDateGain !== null && yearOverYearGain !== null && month.yearToDateFrom === month.yearOverYearFrom;
  return [
    ...(sameYears ? ["Year to date and year on year start from the same statement here, so they are equal."] : []),
    ...(compared
      ? [
          "The euros say what you gained. The percentage says how your funds did, whatever you paid in or took out, so one can be up while the other is down.",
        ]
      : []),
  ];
}
