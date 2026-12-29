import type { JSX } from "preact";
import { type IsoDate, formatDateBrief, formatDateLong } from "../../../../core/values/iso-date";
import { LengthStages, type StagedWords } from "../../shared/ui/words/length-stages";

/** No date is wider, so every date beside another one changes length at the same width. The digits are not a real day. */
const WIDEST: readonly StagedWords[] = [["00 September 0000", "00 Sep 0000"]];

/** A date in its two lengths: "18 December 2026", then "18 Dec 2026". Always day first. */
export function dateStages(date: IsoDate): readonly [string, string] {
  return [formatDateLong(date), formatDateBrief(date)];
}

/**
 * A date with its month in full, or in three letters where that has no room. In a list or a table every date changes
 * together.
 *
 * @catalogue Words
 * @instead choosing a long or a short date for a place whose width changes
 */
export function StagedDate(props: { readonly date: IsoDate }): JSX.Element {
  return <LengthStages words={dateStages(props.date)} beside={WIDEST} />;
}
