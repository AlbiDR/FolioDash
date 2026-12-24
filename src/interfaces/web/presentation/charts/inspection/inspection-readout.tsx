import type { ComponentChildren, JSX } from "preact";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { AnimatedFigure } from "../../animated-figure";
import { ChartDay } from "./chart-day";
import type { Tone } from "../../tone";

/** One value in the readout, already masked by the caller; `value` drives the figure's count and is null while hidden. */
export interface ReadoutItem {
  readonly key: string;
  readonly label: string;
  /** Drawn before the label, for example a series swatch. */
  readonly mark?: ComponentChildren;
  /** Extra classes for the item, for example the series colour. */
  readonly className?: string;
  /** What goes with those classes, for example a sold fund's shade. */
  readonly style?: Readonly<Record<string, string>>;
  readonly highlighted?: boolean;
  readonly value: number | null;
  readonly text: string;
  /** Formats the counting figure; the readout's own formatter by default. */
  readonly format?: (value: number) => string;
  readonly tone?: Tone | null;
  /** A short note after the value, for example how many observations share it. */
  readonly note?: string | null;
}

/**
 * An observation named above the chart with its values. Every chart read by pointing uses this one readout, so a change
 * to it reaches them all. On a chart with a values card the readout keeps the latest observation while the card is read;
 * on a chart without one it follows the observation being read.
 */
export function InspectionReadout(props: {
  /** The observation the values belong to; a line chart's readout names none (line-chart-parts.tsx). */
  readonly date?: string;
  /** The calendar day `date` names, when it names one: shown in fixed slots, so the values beside it never move. */
  readonly day?: IsoDate | undefined;
  /** A second line under the date, for example the statement's reporting role. */
  readonly secondary?: string | null;
  readonly items: readonly ReadoutItem[];
  readonly hidden: boolean;
  readonly formatValue: (value: number) => string;
}): JSX.Element {
  return (
    <div class="chart-readout" aria-hidden="true">
      {props.date !== undefined && (
        <span class="chart-readout-date">
          {props.day === undefined ? props.date : <ChartDay day={props.day} month="short" />}
        </span>
      )}
      {props.secondary != null && <span class="chart-readout-date">{props.secondary}</span>}
      {props.items.map((item) => (
        <span
          key={item.key}
          data-highlighted={item.highlighted === true}
          class={`chart-readout-item${item.className === undefined ? "" : ` ${item.className}`}`}
          style={item.style}
        >
          <span class="chart-readout-label">
            {item.mark}
            {item.label}
          </span>
          <span class={`chart-readout-value${item.tone == null ? "" : ` ${item.tone}`}`}>
            <AnimatedFigure
              value={props.hidden ? null : item.value}
              text={item.text}
              format={item.format ?? props.formatValue}
            />
            {item.note == null ? "" : ` (${item.note})`}
          </span>
        </span>
      ))}
    </div>
  );
}
