import {
  type IsoDate,
  MONTH_NAMES,
  formatDateBrief,
  formatDateLong,
  formatMonthBrief,
  formatMonthShort,
  formatMonthYear,
} from "../../../../../core/values/iso-date";
import { MONTH_GAIN, MONTH_SO_FAR } from "../../../presentation/figures/gain-names";
import type { StagedWords } from "../../../shared/ui/words/length-stages";
import { monthKind } from "../model/reports/month-kind";
import type { OverviewMonth } from "../model/overview-model";

/** A month with its year in every length, longest first. */
export const monthStages = (period: IsoDate) =>
  [formatMonthYear(period), formatMonthBrief(period), formatMonthShort(period)] as const;

/** The name of a month without its year, for example `December`. */
export const monthName = (period: IsoDate): string => MONTH_NAMES[Number(period.slice(5, 7)) - 1] ?? "";

/** What the change of a month is called beside other rows; a month still running says so. */
export const monthGainName = (open: boolean): StagedWords =>
  open ? [MONTH_SO_FAR, "So far"] : [MONTH_GAIN[1], MONTH_GAIN[2]];

/** The day a month is measured to and what its value stands on, for example `30 November 2026 · Market`. */
export function monthDayStages(month: OverviewMonth): readonly [string, string] {
  const kind = monthKind(month);
  return [`${formatDateLong(month.date)} · ${kind}`, `${formatDateBrief(month.date)} · ${kind}`];
}

/**
 * Names the days the comparisons were made against, each once.
 * The first month says that there are none, so the card keeps its height and the steps under it stay where they are pressed.
 */
export function comparisonNote(month: OverviewMonth): string {
  const changes = [
    {
      name: "month on month",
      gain: month.monthlyGain,
      from: month.previousDate,
    },
    {
      name: "year to date",
      gain: month.yearToDateGain,
      from: month.yearToDateFrom,
    },
    {
      name: "year on year",
      gain: month.yearOverYearGain,
      from: month.yearOverYearFrom,
    },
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
