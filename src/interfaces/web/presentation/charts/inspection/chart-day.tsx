import type { JSX } from "preact";
import { dateDigitParts, type IsoDate } from "../../../../../core/values/iso-date";
import "../chart-inspection.css";

/** The parts of a chart's day, each in a slot of its own; a part that changes is the only one that moves. */
export type ChartDayPart = "day" | "month" | "year";

/**
 * A chart's day in fixed slots: two digits for the day, a month as wide as the widest month, and the year, each in
 * tabular figures. Every day therefore takes exactly the same width, so the popups never resize or re-centre while a
 * chart is scrubbed, and down the statement history the days, months and years stand in columns. The popups and the
 * readout name the month in three letters, `04 Feb 2023`, so the short months leave little room before the year; the
 * recorded values name it in full and without a slot, `04 February 2023`. The slider still speaks the full date.
 *
 * After Bklit UI's DateTicker (MIT, Copyright (c) 2026 uixmat; github.com/bklit/bklit-ui,
 * packages/ui/src/charts/tooltip/date-ticker.tsx): the date is split into parts and each part changes on its own. Unlike
 * the ticker, whose pill springs to the width of each label, every slot keeps one width, as FolioDash's popups must
 * never change size while a chart is read (docs/design/component-sources.md).
 */
export function ChartDay(props: {
  readonly day: IsoDate;
  /** Three letters in the popups and the readout; the full name in the recorded values. */
  readonly month: "short" | "long";
  readonly class?: string;
}): JSX.Element {
  const parts = dateDigitParts(props.day, props.month);
  return (
    <span class={props.class === undefined ? "chart-day" : `chart-day ${props.class}`}>
      <span data-part="day">{parts.day}</span>{" "}
      <span class={`chart-day-month chart-day-month-${props.month}`} data-part="month">
        <span>{parts.month}</span>
      </span>{" "}
      <span data-part="year">{parts.year}</span>
    </span>
  );
}
