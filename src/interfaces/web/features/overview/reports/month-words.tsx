import type { JSX } from "preact";
import {
  type IsoDate,
  formatDateBrief,
  formatDateLong,
  formatMonthShort,
  formatMonthYear,
} from "../../../../../core/values/iso-date";
import { LengthStages, type StagedWords } from "../../../shared/ui/words/length-stages";
import { monthKind } from "../model/months/month-kind";
import type { OverviewMonth } from "../model/overview-model";

/** The day a month is measured to and what its value stands on, for example `30 November 2026 · Market`. */
export function monthDayStages(month: OverviewMonth): StagedWords {
  const kind = monthKind(month);
  return [`${formatDateLong(month.date)} · ${kind}`, `${formatDateBrief(month.date)} · ${kind}`];
}

/** No month is wider, so the columns change length together. */
const WIDEST_MONTH: readonly StagedWords[] = [["September 0000", "Sep 00"]];

/** A column heading: the month, with its exact day and what it stands on for anyone who cannot see the card above. */
export function MonthHeading(props: { readonly month: OverviewMonth }): JSX.Element {
  const { month } = props;
  return (
    <>
      <LengthStages words={[formatMonthYear(month.period), formatMonthShort(month.period)]} beside={WIDEST_MONTH} />
      <span class="visually-hidden">, {monthDayStages(month)[0]}</span>
    </>
  );
}

/**
 * Names the days the comparisons were made against, each once.
 * The first month says that there are none, so the card keeps its height and the steps under it stay where they are pressed.
 */
export function comparisonNote(month: OverviewMonth): string {
  const changes = [
    { name: "month on month", gain: month.monthlyGain, from: month.previousDate },
    { name: "year to date", gain: month.yearToDateGain, from: month.yearToDateFrom },
    { name: "year on year", gain: month.yearOverYearGain, from: month.yearOverYearFrom },
  ];
  const names = new Map<IsoDate, string[]>();
  for (const { name, gain, from } of changes)
    if (gain !== null && from !== null) names.set(from, [...(names.get(from) ?? []), name]);
  return names.size === 0
    ? "There is no earlier month to compare this one with."
    : `Compared with ${[...names].map(([date, of]) => `${formatDateLong(date)} (${of.join(" and ")})`).join(", ")}.`;
}

/** What makes a change's figures look wrong when they are right: the same figure twice, or two opposite signs. */
export function comparisonHints(month: OverviewMonth): readonly string[] {
  const { monthlyGain, yearToDateGain, yearOverYearGain } = month;
  const compared = [monthlyGain, yearToDateGain, yearOverYearGain].some((gain) => gain !== null);
  const sameYears =
    yearToDateGain !== null && yearOverYearGain !== null && month.yearToDateFrom === month.yearOverYearFrom;
  return [
    ...(sameYears ? ["Year to date and year on year start from the same day here, so they are equal."] : []),
    ...(compared
      ? [
          "The euros say what you gained. The percentage says how your funds did, whatever you paid in or took out, so one can be up while the other is down.",
        ]
      : []),
  ];
}
