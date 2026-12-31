import type { ChartCurves } from "./curve/daily-curve";
import type { ComponentChildren, JSX } from "preact";
import type { ChartRangeChoice } from "./chart-controls";
import type { ChartIntervalChoice } from "./choices/line-options";
import type { EstimatedGapPath } from "./estimate/estimated-gap";
import type { ObservationName } from "./inspection/observation-name";
import type { PickedLines } from "./inspection/use-picked-lines";
import type { ChartSeries } from "./line-chart-geometry";

/** What a line chart is given (line-chart.tsx). */
export interface LineChartProps {
  readonly id: string;
  /** `always` puts a ring on every plotted point, for a chart whose reader chooses the granularity. Default: only a short history. */
  readonly rings?: "auto" | "always";
  readonly title: string;
  /** Presentation cue for a changed period; plotted observations update immediately. */
  readonly updateKey?: string;
  /** One sentence for assistive technology describing what the chart shows. */
  readonly description: string;
  /** One plain sentence under the title telling anyone what the lines mean. Use it when the lines need explaining up front. */
  readonly subtitle?: string;
  /** A sentence of reference kept with the chart tools instead of above the chart. */
  readonly note?: string;
  /** The chart's time range, drawn by the chart itself so every chart with a range shows the same control in the same place. */
  readonly range?: ChartRangeChoice;
  /** What one point stands for, offered where a month holds several statements; shown with the line choice. */
  readonly interval?: ChartIntervalChoice;
  /** One point stands for a day, so every day with a statement or a published price is one, and carries a ring. */
  readonly marksDays?: boolean;
  /** A line of figures under the range, about the period it shows. */
  readonly periodFigures?: ComponentChildren;
  /** Fit the value axis to the value alone, for a period so short that it hardly moves (use-close-up.ts). */
  readonly closeUp?: boolean;
  readonly series: readonly ChartSeries[];
  /**
   * The chart's value lines day by day over their whole history (curve/daily-curve.ts), by series id. A period is then a
   * view of these lines, and a change of period moves that view. Without them another
   * period is drawn at once.
   */
  readonly curves?: ChartCurves | undefined;
  readonly estimatedIntervals?: readonly EstimatedGapPath[];
  readonly estimateObservations?: readonly ChartSeries[];
  /**
   * True at a time when the chart's subject is not held at all (a fund sold out, before it is bought again). Such a time
   * is named "No holding" in place of its kind, carries no ring, and shows no values where it is read: the lines run
   * through it, but there is nothing to say about it.
   */
  readonly idleAt?: (time: number) => boolean;
  /** The one figure read at an idle time, if any: a label and a euro value, in a popup of its own line. */
  readonly idleReading?: (time: number) => { readonly label: string; readonly value: number } | null;
  /** Names a position on the time axis. Generated ticks are calendar positions, so this must describe a date, not a statement. */
  readonly formatTime: (time: number) => string;
  /** Names an observation as its exact day, then its kind, wherever it is read. Defaults to `formatTime` alone. */
  readonly nameObservation?: (time: number) => ObservationName;
  readonly formatValue: (value: number) => string;
  /** Short axis labels may use k/M; the exact formatter still owns the readout, accessible name and values table. It is told every tick of the axis, so close ones can be kept apart. */
  readonly formatAxisValue?: (value: number, ticks: readonly number[]) => string;
  /** Extend the value axis to zero. Off by default: the axis fits the data. */
  readonly includeZero?: boolean;
  /** Start the axis at zero; lines stay on or above it (line-chart-geometry.ts). */
  readonly zeroFloor?: boolean;
  /** Drawn in place of the readout, told which lines are picked, for a legend that always shows the latest figures. */
  readonly figures?: (state: { readonly picked: PickedLines }) => JSX.Element;
  /** Text under the lines to pick from, on a chart without tools. */
  readonly linesNote?: string;
  /** Fill the area under the first series, as Apple's Stocks does. */
  readonly fillFirst?: boolean;
  /** Grow the plot to use height the card is given beside taller neighbours, never shrinking below the standard height. */
  readonly fillHeight?: boolean;
  /**
   * With `fillHeight`, beside neighbours: the card's height with its disclosures closed, in pixels. The plot takes what
   * the rest of the card leaves, whatever the neighbours measure, so an opened disclosure grows the card and closing it
   * gives the height back.
   */
  readonly matchHeight?: number;
  /** Offer chart tools and the complete date-by-series table when the chart has a small enough data shape to be useful. */
  readonly showInspectionDetails?: boolean;
  /**
   * Text shown when there is nothing to plot. A chart with a range keeps its plot and its controls under it, so another
   * period can be chosen; give `range` only to a chart that has something to plot in one of its periods.
   */
  readonly emptyMessage: string;
  /**
   * The values reveal no amount the person owns, such as one share's price (FD-034), so they stay written when amounts
   * are hidden. Never set it for a value, a gain or anything that adds up to one.
   */
  readonly revealsNoAmount?: boolean;
  /**
   * Draws a values card beside the observation being read and marks it on every line. The card says what was read, the
   * date pill when, and the readout above keeps the latest observation, so each fact is shown once.
   *
   * `"line"`, for a chart of many lines: the card and the mark belong to the line pointed at or tapped, so any line says
   * its name. Once lines are picked they belong to those, all at once, so they are compared at one date, and the value
   * axis fits them alone.
   */
  readonly inspectionTooltip?: boolean | "line";
  /** Where a page key moves the active point from `time`; the chart snaps it to the nearest point in that direction. */
  readonly pageTarget?: (time: number, direction: 1 | -1) => number;
}
