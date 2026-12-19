import type { JSX, RefObject } from "preact";
import { useId } from "preact/hooks";
import { InspectionDot } from "./inspection/chart-crosshair";
import { RING_RADIUS } from "./plot/chart-fades";
import { InspectionReadout } from "./inspection/inspection-readout";
import { type FilledLine, SeriesShapes } from "./plot/series-shapes";
import { InspectionTooltip } from "./inspection/inspection-tooltip";
import { clipRect } from "./motion/camera-flight";
import { chartArrivalClass, chartArrivalOrder } from "./motion/recipe";
import type { ChartGeometry, PlottedSeries } from "./line-chart-geometry";
import { SeriesSwatch } from "./chart-legend";
import { isValueLine, seriesClass, statementRings } from "./line-chart-layout";
import { printedTickLabels } from "./axis/axis-labels";
import { formatDayMonth, parseIsoDate } from "../../../../core/values/iso-date";

/**
 * What a line shows at a time where it has no point. A dashed line (net invested) with recorded points either side of
 * an inspected day between statements is not known there: the later statement recorded money in or out, on a day it
 * does not say. Anywhere else the line simply has nothing to show.
 */
export function missingFigure(entry: PlottedSeries, time: number | undefined): string {
  if (time === undefined || !entry.dashed) return "Unavailable";
  const later = entry.points.find((point) => point.time > time);
  const earlier = entry.points.some((point) => point.time < time);
  const day = later === undefined ? null : parseIsoDate(new Date(later.time).toISOString().slice(0, 10));
  return earlier && day !== null ? `Not known, money moved by ${formatDayMonth(day)}` : "Unavailable";
}

/** The values at one time, spoken: each plain line's label and figure, or what `missingFigure` says where it has no point there. */
export function describeValues(
  series: readonly PlottedSeries[],
  time: number | undefined,
  show: (value: number) => string,
): string {
  return series
    .filter((entry) => !entry.muted)
    .map((entry) => {
      const point = entry.points.find((candidate) => candidate.time === time);
      return `${entry.label}: ${point === undefined ? missingFigure(entry, time) : show(point.value)}${point?.detail == null ? "" : ` (${point.detail})`}`;
    })
    .join("; ");
}

export function ChartReadout(props: {
  readonly series: readonly PlottedSeries[];
  readonly activeTime: number | undefined;
  readonly highlight: string | null;
  readonly show: (value: number) => string;
  readonly hidden: boolean;
  readonly formatValue: (value: number) => string;
}): JSX.Element {
  const { activeTime, highlight, show } = props;
  // The figures are the lines' values (portfolio-mobile-redesign.md, Performance): a quiet companion line and the
  // checkpoint markers are read in the tooltip and the values table instead.
  const items = props.series.flatMap((entry, index) => {
    if (entry.muted || entry.markers) return [];
    const point = entry.points.find((candidate) => candidate.time === activeTime);
    return [
      {
        key: entry.id,
        label: entry.label,
        mark: <SeriesSwatch markers={false} />,
        className: seriesClass(index, entry),
        highlighted: highlight === entry.id,
        value: point?.value ?? null,
        text: point === undefined ? "-" : show(point.value),
        note: point?.detail == null || point.role !== null ? null : point.detail,
      },
    ];
  });
  return <InspectionReadout items={items} hidden={props.hidden} formatValue={props.formatValue} />;
}

/** The one rendering boundary from plotted series to their SVG marks. */
export function ChartSeriesLayer(props: {
  readonly id: string;
  readonly plot: ChartGeometry["plot"];
  readonly series: readonly PlottedSeries[];
  readonly activeTime: number | undefined;
  readonly lastTime: number | undefined;
  readonly fillFirst: boolean;
  readonly hidden: boolean;
  readonly highlight: string | null;
  /** The value line drawn through every statement with the days between them filled; null when not offered. */
  readonly filled?: FilledLine | null;
  /** `always` rings every plotted point; the default rings a short enough history (line-chart-layout.ts). */
  readonly rings?: "auto" | "always";
}): JSX.Element {
  // One ring decision for the whole chart (line-chart-layout.ts).
  const ringHistory = statementRings(props.series, props.rings);
  return (
    <>
      {props.series.map((entry, index) => {
        // A plain value line fades out at both ends; a dashed, quiet or marker series keeps its own look.
        const plain = isValueLine(entry);
        // A ring on each statement, only for a short enough history that they stay apart.
        const ringed = plain && ringHistory && entry.points.length > 1;
        const filled = index === 0 && props.filled != null ? props.filled : null;
        return (
          <g
            key={entry.id}
            class={`chart-series ${seriesClass(index, entry)}${entry.muted ? " muted" : ""}${ringed ? " ringed" : ""}${props.highlight !== null && props.highlight !== entry.id ? " unfocused" : ""}`}
            data-series={entry.id}
          >
            <SeriesShapes
              id={props.id}
              plot={props.plot}
              entry={entry}
              index={index}
              plain={plain}
              fillFirst={props.fillFirst}
              filled={filled}
            />
            {entry.markers &&
              entry.points.map((point) => (
                <path
                  key={point.time}
                  class={`checkpoint-marker ${chartArrivalClass("marker")}${point.time === props.activeTime ? " is-active" : ""}`}
                  d={`M ${String(point.x)} ${String(point.y - 7)} L ${String(point.x + 7)} ${String(point.y)} L ${String(point.x)} ${String(point.y + 7)} L ${String(point.x - 7)} ${String(point.y)} Z`}
                  data-time={point.time}
                  style={chartArrivalOrder(entry.points.indexOf(point))}
                  {...(props.hidden ? {} : { "data-value": point.value })}
                />
              ))}
            {(entry.muted || entry.markers
              ? []
              : entry.points.filter(
                  (point) => ringed || point.time === props.activeTime || point.time === props.lastTime,
                )
            ).map((point) => {
              const active = point.time === props.activeTime;
              const last = point.time === props.lastTime;
              return (
                <circle
                  key={point.time}
                  class={`${active ? "is-active" : last ? "is-last" : ""}${point.role === "close" ? " is-close" : ""}`}
                  cx={point.x}
                  cy={point.y}
                  r={ringed && !active && !last ? (point.role === "close" ? 4 : RING_RADIUS) : 4.5}
                  data-time={point.time}
                  {...(props.hidden ? {} : { "data-value": point.value })}
                />
              );
            })}
          </g>
        );
      })}
    </>
  );
}

/** How strong a value-axis guide is along the plot: nothing at the left edge, full from a little past the middle. */
const RULE_FADE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.55, 1],
  [1, 1],
];

/**
 * The value axis (portfolio-mobile-redesign.md, Rules shared by every card): a faint dotted guide across the plot at each
 * round step, the lowest one solid as the baseline, and each step's label right-aligned to the card's margin.
 */
export function ChartValueAxis(props: {
  readonly group: RefObject<SVGGElement | null>;
  readonly geometry: ChartGeometry;
  /** Where the labels end: the drawing's right edge, less the labels' edge clearance. */
  readonly right: number;
  readonly format: (value: number) => string;
  /** The tick's label as it reads when amounts are shown, so neighbours that round to the same label print once. */
  readonly distinct: (value: number) => string;
}): JSX.Element {
  const { plot, yTicks } = props.geometry;
  const edge = plot.left + plot.width;
  const printed = printedTickLabels(yTicks.map((tick) => props.distinct(tick.value)));
  const bottom = plot.top + plot.height;
  // The guides fade in from the plot's left edge and reach their strength toward the labels they lead to, as the hatch
  // fades toward the top and bottom (owner feedback 2026-12-10: the lines behind a chart soft and shaded, never flat).
  const fade = `${useId()}-rule-fade`;
  return (
    <g ref={props.group} class="chart-value-axis">
      <defs>
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1={plot.left} x2={edge} y1={0} y2={0}>
          {RULE_FADE.map(([offset, opacity]) => (
            <stop key={offset} class="chart-rule-stop" offset={offset} stop-opacity={opacity} />
          ))}
        </linearGradient>
      </defs>
      {yTicks.map((tick, index) => (
        <g key={tick.value} data-tick={tick.value} data-y={tick.y}>
          <line
            class={Math.abs(tick.y - bottom) < 0.5 ? "chart-rule chart-baseline" : "chart-rule"}
            x1={plot.left}
            x2={edge}
            y1={tick.y}
            y2={tick.y}
            style={{ stroke: `url(#${fade})` }}
          />
          {printed[index] === true && (
            <text class="chart-tick" x={props.right} y={tick.y} text-anchor="end" dominant-baseline="middle">
              {props.format(tick.value)}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

export function ChartInspectionDots(props: {
  readonly series: readonly PlottedSeries[];
  readonly time: number | undefined;
  readonly highlight: string | null;
}): JSX.Element {
  return (
    <g class="chart-inspection-dots" aria-hidden="true">
      {props.series.map((entry, index) =>
        entry.muted || entry.markers ? null : (
          <InspectionDot
            key={entry.id}
            className={seriesClass(index, entry)}
            highlighted={props.highlight === null || props.highlight === entry.id}
            point={entry.points.find(({ time }) => time === props.time)}
          />
        ),
      )}
    </g>
  );
}

export function ChartInspectionTooltip(props: {
  readonly series: readonly PlottedSeries[];
  readonly time: number;
  readonly anchor: number;
  readonly show: (value: number) => string;
}): JSX.Element {
  const rows = props.series.flatMap((entry) => {
    if (entry.muted) return [];
    const point = entry.points.find(({ time }) => time === props.time);
    // A checkpoint's row is kept where it has no value, drawn invisible, so the tooltip never changes size.
    return [
      {
        key: entry.id,
        label: entry.label,
        value: point === undefined ? missingFigure(entry, props.time) : props.show(point.value),
        reserved: entry.markers && point === undefined,
      },
    ];
  });
  return <InspectionTooltip anchor={props.anchor} rows={rows} />;
}

/** The plot's rectangle, padded above and to the right for the marks on its edge, that the series are clipped to while the camera moves. */
export function PlotClip(props: { readonly id: string; readonly plot: ChartGeometry["plot"] }): JSX.Element {
  const { x, y, width, height } = clipRect(props.plot);
  return (
    <clipPath id={props.id}>
      <rect x={x} y={y} width={width} height={height} />
    </clipPath>
  );
}
