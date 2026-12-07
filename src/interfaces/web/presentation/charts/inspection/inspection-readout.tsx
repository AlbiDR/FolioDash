import type { ComponentChildren, JSX } from "preact";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { AnimatedFigure } from "../../animated-figure";
import { ChartDay } from "./chart-day";

/** One value in the readout, already masked by the caller; `value` drives the figure's count and is null while hidden. */
export interface ReadoutItem {
  readonly key: string;
  readonly label: string;
  /** Drawn before the label, for example a series swatch. */
  readonly mark?: ComponentChildren;
  /** Extra classes for the item, for example the series colour. */
  readonly className?: string;
  readonly highlighted?: boolean;
  /** Kept in place but never seen, so the readout keeps one size where an item has no value. */
  readonly reserved?: boolean;
  readonly value: number | null;
  readonly text: string;
  /** Formats the counting figure; the readout's own formatter by default. */
  readonly format?: (value: number) => string;
  readonly tone?: "gain" | "loss" | null;
  /** A short note after the value, for example how many observations share it. */
  readonly note?: string | null;
}

/**
 * The observation being read, named above the chart with its values. Every chart read by pointing uses this one readout,
 * so a change to it reaches them all. It is the one place a reading's values are shown: the date pill names the date and
 * its kind, and no values card is drawn over the plot. While a chart is read, `immediate` makes the figures change at
 * once.
 */
export function InspectionReadout(props: {
  readonly date: string;
  /** The calendar day `date` names, when it names one: shown in fixed slots, so the values beside it never move. */
  readonly day?: IsoDate | undefined;
  /** A second line under the date, for example the statement's reporting role. */
  readonly secondary?: string | null;
  readonly items: readonly ReadoutItem[];
  readonly hidden: boolean;
  readonly immediate: boolean;
  readonly formatValue: (value: number) => string;
}): JSX.Element {
  return (
    <div class="chart-readout" aria-hidden="true">
      <span class="chart-readout-date">
        {props.day === undefined ? props.date : <ChartDay day={props.day} month="short" />}
      </span>
      {props.secondary != null && <span class="chart-readout-date">{props.secondary}</span>}
      {props.items.map((item) => (
        <span
          key={item.key}
          data-highlighted={item.highlighted === true}
          class={`chart-readout-item${item.className === undefined ? "" : ` ${item.className}`}${item.reserved === true ? " reserved" : ""}`}
        >
          <span class="chart-readout-label">
            {item.mark}
            {item.label}
          </span>
          <span class={`chart-readout-value${item.tone == null ? "" : ` ${item.tone}`}`}>
            <AnimatedFigure
              value={props.hidden || props.immediate ? null : item.value}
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
