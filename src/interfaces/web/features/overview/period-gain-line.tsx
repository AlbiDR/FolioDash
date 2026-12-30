import type { JSX } from "preact";
import { Signed } from "../../presentation/figures/signed-figures";
import { TOTAL_GAIN } from "../../presentation/figures/gain-names";
import { formatDateBrief, formatDayMonth, type IsoDate } from "../../../../core/values/iso-date";
import type { PeriodGain } from "./model/chart/period-gain";

/**
 * What the period of a Performance chart gained, on one line under its range. The day is the one the gain is counted
 * from, with its year only where that is not the year of the newest value (`end`).
 *
 * @catalogue Amounts and privacy
 * @instead a sentence with the gain of a chart's period
 */
export function PeriodGainLine(props: { readonly gain: PeriodGain; readonly end: IsoDate }): JSX.Element {
  const { since, cents } = props.gain;
  const day =
    since === null ? "" : since.slice(0, 4) === props.end.slice(0, 4) ? formatDayMonth(since) : formatDateBrief(since);
  return (
    <p class="period-gain">
      <span class="period-gain-name">{since === null ? TOTAL_GAIN[0] : `Gain since ${day}`}</span>
      <Signed cents={cents} />
    </p>
  );
}
