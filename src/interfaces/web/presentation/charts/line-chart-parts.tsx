import { dotKind } from "./estimate/market-day";
import type { JSX, RefObject } from "preact";
import { InspectionDot } from "./inspection/chart-crosshair";
import {
  CHECKPOINT_READ_REACH,
  CHECKPOINT_REACH,
  diamond,
  dotSize,
  LATEST_RADIUS,
  LATEST_RADIUS_MANY,
} from "./plot/chart-marks";
import { InspectionReadout } from "./inspection/inspection-readout";
import { type FilledLine, SeriesShapes } from "./plot/series-shapes";
import { CurveDots, CurveShapes } from "./curve/curve-shapes";
import type { CurveScene } from "./curve/curve-paint";
import { InspectionTooltip } from "./inspection/inspection-tooltip";
import { NOT_KNOWN } from "./inspection/observation-name";
import { chartArrivalClass, chartArrivalOrder } from "./motion/recipe";
import { useFirstArrival } from "./motion/use-first-arrival";
import type { PickedLines } from "./inspection/use-picked-lines";
import type { ChartGeometry, PlottedSeries } from "./line-chart-geometry";
import { fundStyle } from "../fund-color";
import { SeriesSwatch } from "./chart-legend";
import { clipRect, GUIDE_OVERHANG, isValueLine, seriesClass, drawsDots } from "./line-chart-layout";
import { printedTickLabels } from "./axis/axis-labels";
import { ValueLabel } from "./axis/value-label";

/**
 * The values at one time, spoken: each plain line's label and figure, or "Not known" where it has no point there. While
 * the axis fits some lines (`fit`), the others are not drawn, so they are not spoken either. What a statement or an
 * estimate is belongs to its date, which is spoken before.
 */
export function describeValues(
  series: readonly PlottedSeries[],
  time: number | undefined,
  show: (value: number) => string,
  fit?: PickedLines,
): string {
  return series
    .filter((entry) => !entry.muted && fit?.has(entry.id) !== false)
    .map((entry) => {
      const point = entry.points.find((candidate) => candidate.time === time);
      return `${entry.label}: ${point === undefined ? NOT_KNOWN : show(point.value)}${point?.detail == null || point.role !== null ? "" : ` (${point.detail})`}`;
    })
    .join("; ");
}

export function ChartReadout(props: {
  readonly series: readonly PlottedSeries[];
  readonly activeTime: number | undefined;
  readonly picked: PickedLines;
  /** The only lines the plot draws, if not all of them: another keeps its figure and has no key to a line. */
  readonly drawnOnly?: PickedLines | undefined;
  readonly show: (value: number) => string;
  readonly hidden: boolean;
  readonly formatValue: (value: number) => string;
}): JSX.Element {
  const { activeTime, picked, show } = props;
  // The figures are the lines' values (portfolio-mobile-redesign.md, Performance): a quiet companion line and the
  // checkpoint markers are read in the tooltip and the values table instead.
  const items = props.series.flatMap((entry, index) => {
    if (entry.muted || entry.markers) return [];
    const point = entry.points.find((candidate) => candidate.time === activeTime);
    return [
      {
        key: entry.id,
        label: entry.label,
        mark: <SeriesSwatch away={props.drawnOnly?.has(entry.id) === false} />,
        className: seriesClass(index, entry),
        style: fundStyle(entry.fundColor),
        highlighted: picked.has(entry.id),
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
  readonly picked: PickedLines;
  /** A chart of many lines, which are drawn thinner and with a smaller latest dot. */
  readonly many?: boolean;
  /** The value line drawn through every statement with the days between them filled; null when not offered. */
  readonly filled?: FilledLine | null;
  /** The one curve the value line and net invested are drawn from (curve/curve-paint.ts); null where a chart has none. */
  readonly scene?: CurveScene | null;
  /** `always` marks every plotted point; the default marks a short enough history (line-chart-layout.ts). */
  readonly dots?: "auto" | "always";
  /** Times at which nothing is held: their points carry no dot, even while read (`LineChartProps.idleAt`). */
  readonly idleAt?: (time: number) => boolean;
}): JSX.Element {
  // One decision on dots for the whole chart (line-chart-layout.ts).
  const dotHistory = drawsDots(props.series, props.dots);
  // Checkpoints another period brings back come in with its movement, not once more with the page (UXC-19).
  const marked = props.series.flatMap((entry) => (entry.markers ? entry.points.map(({ time }) => time) : []));
  const arriving = useFirstArrival(marked.join());
  return (
    <g class={props.many === true ? "chart-series-layer chart-many" : "chart-series-layer"}>
      {props.series.map((entry, index) => {
        // A dot on each point, whose look says how sure its value is (UI-57).
        const dotted = isValueLine(entry) && dotHistory && entry.points.length > 1;
        const filled = index === 0 && props.filled != null ? props.filled : null;
        const scene = props.scene ?? null;
        const own = scene?.lines.find((line) => line.id === entry.id);
        const curved = own?.shows === "value";
        // Where the curve is drawn, a mark is put in its place by it, at rest and while the view moves.
        const mark = (point: { readonly time: number; readonly value: number }) =>
          scene === null ? {} : { "data-mark": `${String(point.time)} ${String(point.value)}` };
        return (
          <g
            key={entry.id}
            class={`${groupClass(index, entry, props.picked)}${dotted ? " dotted" : ""}`}
            style={fundStyle(entry.fundColor)}
            data-series={entry.id}
          >
            {curved ? (
              <>
                <CurveShapes
                  id={props.id}
                  series={entry.id}
                  // Many lines keep one strength each: a fund stands out by being picked.
                  graded={props.many !== true}
                  filled={props.fillFirst}
                />
                {dotted && <CurveDots />}
              </>
            ) : own !== undefined ? (
              <path class="line" data-curve={entry.id} fill="none" />
            ) : (
              <SeriesShapes
                id={props.id}
                entry={entry}
                index={index}
                fillFirst={props.fillFirst}
                filled={filled}
                foot={props.plot.top + props.plot.height}
              />
            )}
            {entry.markers &&
              entry.points.map((point) => (
                <path
                  key={point.time}
                  class={`checkpoint-marker ${arriving ? chartArrivalClass("marker") : ""}${point.time === props.activeTime ? " is-active" : ""}`}
                  d={diamond(point, CHECKPOINT_REACH)}
                  data-time={point.time}
                  {...mark(point)}
                  style={chartArrivalOrder(entry.points.indexOf(point))}
                  {...(props.hidden ? {} : { "data-value": point.value })}
                />
              ))}
            {(entry.muted || entry.markers
              ? []
              : entry.points.filter(
                  (point) =>
                    point.time === props.lastTime ||
                    (props.idleAt?.(point.time) !== true && ((dotted && !curved) || point.time === props.activeTime)),
                )
            ).map((point) => {
              const active = point.time === props.activeTime;
              const last = point.time === props.lastTime;
              return (
                <circle
                  key={point.time}
                  class={`${active ? "is-active" : last ? "is-last" : ""} is-${dotKind(point)}`}
                  cx={point.x}
                  cy={point.y}
                  r={
                    dotted && !active && !last
                      ? dotSize(props.plot.width, dotKind(point), props.many).radius
                      : props.many === true
                        ? LATEST_RADIUS_MANY
                        : LATEST_RADIUS
                  }
                  data-time={point.time}
                  {...mark(point)}
                  {...(props.hidden ? {} : { "data-value": point.value })}
                />
              );
            })}
          </g>
        );
      })}
      <FirstDots {...props} />
    </g>
  );
}

/** What every group of a series' marks is called: its color, and whether it stands back or out. */
function groupClass(index: number, entry: PlottedSeries, picked: PickedLines): string {
  const state = picked.size === 0 ? "" : picked.has(entry.id) ? " focused" : " unfocused";
  return `chart-series ${seriesClass(index, entry)}${entry.muted ? " muted" : ""}${state}`;
}

/**
 * The solid dot a line begins with, as it ends, on every period and step and on an estimate too (UI-58). They lie over
 * every line, the first value on top: a history often begins with the value equal to what was invested.
 */
function FirstDots(props: Parameters<typeof ChartSeriesLayer>[0]): JSX.Element[] {
  return props.series
    .flatMap((entry, index) => {
      const point = entry.points[0];
      const bare = entry.muted || entry.markers || point === undefined || point.time === props.lastTime;
      if (bare || props.idleAt?.(point.time) === true) return [];
      return (
        <g key={`first-${entry.id}`} class={groupClass(index, entry, props.picked)} style={fundStyle(entry.fundColor)}>
          <circle
            class="is-first"
            cx={point.x}
            cy={point.y}
            r={props.many === true ? LATEST_RADIUS_MANY : LATEST_RADIUS}
            data-first={entry.id}
            {...(props.scene == null ? {} : { "data-mark": `${String(point.time)} ${String(point.value)}` })}
          />
        </g>
      );
    })
    .reverse();
}

/**
 * The value axis (portfolio-mobile-redesign.md, Rules shared by every card): a faint hairline across the chart at each round
 * step, the lowest one stronger as the baseline, and each step's label right-aligned to the card's margin. The guides start at
 * the chart's own edge, before the first observation, and end just past the last one.
 */
export function ChartValueAxis(props: {
  readonly group: RefObject<SVGGElement | null>;
  readonly geometry: ChartGeometry;
  /** Where the labels end: the drawing's right edge, less the labels' edge clearance. */
  readonly right: number;
  readonly hidden: boolean;
  /** The tick's label as it reads when amounts are shown, so neighbours that round to the same label print once. */
  readonly label: (value: number) => string;
}): JSX.Element {
  const { plot, yTicks } = props.geometry;
  const edge = plot.left + plot.width + GUIDE_OVERHANG;
  const printed = printedTickLabels(yTicks.map((tick) => props.label(tick.value)));
  const bottom = plot.top + plot.height;
  return (
    <g ref={props.group} class="chart-value-axis">
      {yTicks.map((tick, index) => (
        <g key={tick.value} data-tick={tick.value} data-y={tick.y}>
          <line
            class={Math.abs(tick.y - bottom) < 0.5 ? "chart-rule chart-baseline" : "chart-rule"}
            x1={0}
            x2={edge}
            y1={tick.y}
            y2={tick.y}
          />
          {printed[index] === true && (
            <ValueLabel
              x={props.right}
              y={tick.y}
              text={props.label(tick.value)}
              hidden={props.hidden}
              middle="letters"
            />
          )}
        </g>
      ))}
    </g>
  );
}

export function ChartInspectionDots(props: {
  readonly series: readonly PlottedSeries[];
  readonly time: number | undefined;
  readonly picked: PickedLines;
  /** Mark these lines alone, on a chart whose card names only some of them. */
  readonly only?: readonly string[] | undefined;
  readonly drawnOnly?: PickedLines | undefined;
}): JSX.Element {
  const read = (entry: PlottedSeries) => entry.points.find(({ time }) => time === props.time);
  return (
    <g class="chart-inspection-dots" aria-hidden="true">
      {props.series.map((entry, index) =>
        entry.muted ||
        entry.markers ||
        props.only?.includes(entry.id) === false ||
        props.drawnOnly?.has(entry.id) === false ? null : (
          <InspectionDot
            key={entry.id}
            className={seriesClass(index, entry)}
            style={fundStyle(entry.fundColor)}
            highlighted={props.only !== undefined || props.picked.size === 0 || props.picked.has(entry.id)}
            point={read(entry)}
          />
        ),
      )}
      {/* Last, so in front: a checkpoint sits on the value's line, where that line's dot would cover it. */}
      {props.series.map((entry, index) => {
        const point = entry.markers && props.only === undefined ? read(entry) : undefined;
        return point === undefined ? null : (
          <path
            key={entry.id}
            class={`checkpoint-read ${seriesClass(index, entry)}`}
            d={diamond(point, CHECKPOINT_READ_REACH)}
          />
        );
      })}
    </g>
  );
}

export function ChartInspectionTooltip(props: {
  readonly series: readonly PlottedSeries[];
  readonly time: number;
  readonly anchor: number;
  readonly show: (value: number) => string;
  /**
   * Read these lines alone. One has its name on a line of its own, never shortened, over its value. More are a row each,
   * with the key to the line, and a row stays where its line has no value, so the card keeps its size.
   */
  readonly only?: readonly string[] | undefined;
}): JSX.Element {
  const compared = props.only !== undefined && props.only.length > 1;
  const rows = props.series.flatMap((entry, index) => {
    if (entry.muted || props.only?.includes(entry.id) === false) return [];
    const point = entry.points.find(({ time }) => time === props.time);
    // A checkpoint's row is kept where it has no value, drawn invisible, so the tooltip never changes size.
    return [
      {
        key: entry.id,
        label: entry.label,
        value: point === undefined ? (compared ? "-" : NOT_KNOWN) : props.show(point.value),
        reserved: entry.markers && point === undefined,
        ...(compared
          ? {
              mark: (
                <span class={`chart-inspection-key ${seriesClass(index, entry)}`} style={fundStyle(entry.fundColor)}>
                  <SeriesSwatch short />
                </span>
              ),
            }
          : {}),
      },
    ];
  });
  return <InspectionTooltip anchor={props.anchor} rows={rows} stacked={props.only !== undefined && !compared} />;
}

/**
 * The rectangle the series are clipped to while a chart moves: the plot, padded above and to the right for the marks on
 * its edge. Lines drawn from a curve end at the sides by themselves (`ownEdges`), so there the left has room for a mark too.
 */
export function PlotClip(props: {
  readonly id: string;
  readonly plot: ChartGeometry["plot"];
  readonly ownEdges?: boolean;
}): JSX.Element {
  const { x, y, width, height } = clipRect(props.plot);
  const [side, foot] = props.ownEdges === true ? [10, 2] : [0, 0];
  return (
    <clipPath id={props.id}>
      <rect x={x - side} y={y} width={width + side} height={height + foot} />
    </clipPath>
  );
}

/** The canvas a worker draws a moving chart on in Safari (worker/hand-over.ts), beside the chart's own drawing. */
export function MovingCanvas(): JSX.Element {
  return <canvas class="chart-moving" width={0} height={0} aria-hidden="true" />;
}
