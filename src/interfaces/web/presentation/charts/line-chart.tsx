import "./chart-inspection.css";
import { useValueAxis } from "./use-value-axis";
import { dropRepeatedLabels } from "./axis/axis-labels";
import { DatePill, inspectionDate } from "./axis/date-pill";
import { TimeAxis } from "./axis/time-axis";
import { useAxisLabels } from "./axis/use-axis-labels";
import type { ComponentChildren, JSX, TargetedPointerEvent } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { usePrivacy } from "../privacy/privacy";
import { axisLabelText, visibleFormatter } from "../privacy/privacy-choice";
import { type ChartSeries, computeLineChart } from "./line-chart-geometry";
import { LAYOUT } from "./line-chart-layout";
import { ChartLegend } from "./chart-legend";
import { estimateCoordinates, estimatedInspection, EstimatedGapLayer } from "./estimate/estimated-gap-layer";
import { dateAtChartPosition, EstimatedDateControl, EstimatedGapToggle } from "./estimate/estimated-date-control";
import type { EstimatedGapPath } from "./estimate/estimated-gap";
import {
  ChartReadout,
  ChartValueAxis,
  ChartInspectionDots,
  ChartInspectionTooltip,
  ChartSeriesLayer,
} from "./line-chart-parts";
import { estimatedDateLabel, useEstimatedInputs } from "./estimate/use-estimated-inputs";
import { ChartCrosshair } from "./inspection/chart-crosshair";
import { ChartInspectionDetails } from "./inspection/inspection-details";

import { ChartBackdrop } from "./plot/chart-fades";
import { useChartSize } from "./use-chart-size";
import { useGeometryMorph } from "./motion/use-geometry-morph";
import { useUpdateFade } from "./use-update-fade";

export interface LineChartProps {
  readonly id: string;
  readonly title: string;
  /** Presentation cue for a changed period; plotted observations update immediately. */
  readonly updateKey?: string;
  /** One sentence for assistive technology describing what the chart shows. */
  readonly description: string;
  /** One plain sentence under the title telling anyone what the lines mean. Use it when the lines need explaining up front. */
  readonly subtitle?: string;
  /** A sentence of reference kept with the chart tools instead of above the chart. */
  readonly note?: string;
  /** A control that governs only this chart, shown beside its title. */
  readonly controls?: ComponentChildren;
  readonly series: readonly ChartSeries[];
  readonly estimatedIntervals?: readonly EstimatedGapPath[];
  readonly estimateObservations?: readonly ChartSeries[];
  /** Names a position on the time axis. Generated ticks are calendar positions, so this must describe a date, not a statement. */
  readonly formatTime: (time: number) => string;
  /** Names an actual observation in the readout, the spoken value and the table. Defaults to `formatTime`. */
  readonly formatObservation?: (time: number) => string;
  /** Exact extraction detail for a dated statement, presented beneath its month in the values table. */
  readonly formatObservationDetail?: (time: number) => string | null;
  readonly formatValue: (value: number) => string;
  /** Short axis labels may use k/M; the exact formatter still owns the readout, accessible name and values table. */
  readonly formatAxisValue?: (value: number) => string;
  readonly axisUnit?: string;
  /** Extend the value axis to zero. Off by default: the axis fits the data. */
  readonly includeZero?: boolean;
  /** Fill the area under the first series, as Apple's Stocks does. */
  readonly fillFirst?: boolean;
  /** Grow the plot to use height the card is given beside taller neighbours, never shrinking below the standard height. */
  readonly fillHeight?: boolean;
  /** Offer chart tools and the complete date-by-series table when the chart has a small enough data shape to be useful. */
  readonly showInspectionDetails?: boolean;
  /** Text shown when there is nothing to plot. */
  readonly emptyMessage: string;
  readonly inspectionTooltip?: boolean;
  /** Names what the active point stands for, such as a week's statements and their range. `show` masks amounts. */
  readonly bucketNote?: (time: number, show: (value: number) => string) => string | null;
  /** Where a page key moves the active point from `time`; the chart snaps it to the nearest point in that direction. */
  readonly pageTarget?: (time: number, direction: 1 | -1) => number;
}
/**
 * A multi-series line chart drawn as SVG. Drag or hover across it to read any
 * month's values, as in Stocks. Series are told apart by colour and a direct
 * legend and table. When amounts are hidden, no value is written on the axis, in
 * the readout, in the table or in the page's data attributes; only the shape
 * remains. The plotted values are also available as a table.
 */
export function LineChart(props: LineChartProps): JSX.Element {
  const hidden = usePrivacy();
  const plot = useRef<SVGSVGElement>(null);
  const seriesLayer = useRef<SVGGElement>(null);
  useUpdateFade(plot, props.updateKey, hidden);
  const [scrubbed, setScrubbed] = useState<number | null>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [dateFocused, setDateFocused] = useState(false);
  const estimates = useEstimatedInputs(props.series, props.estimatedIntervals, props.estimateObservations);
  const { enabled: estimateMode, chartSeries, times } = estimates;
  const touchStart = useRef<{ readonly previous: number | null } | null>(null);
  const dateControl = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLElement>(null);
  const fillHeight = props.fillHeight === true;
  const show = useMemo(() => visibleFormatter(hidden, props.formatValue), [hidden, props.formatValue]);
  const { width, filledHeight } = useChartSize(container, plot, fillHeight);
  const plotHeight = fillHeight && filledHeight !== null ? filledHeight : LAYOUT.height;
  const layout = { ...LAYOUT, width, height: width < 480 ? 200 : plotHeight };
  // Drawing geometry depends only on the series and the axis choice, so reading values by hovering does not redo it.
  const includeZero = props.includeZero ?? false;
  const formatAxisValue = props.formatAxisValue ?? props.formatValue;
  const valueAxisKey = useMemo(
    () => ({ series: chartSeries, includeZero, formatAxisValue, hidden }),
    [chartSeries, includeZero, formatAxisValue, hidden],
  );
  const valueAxis = useValueAxis(valueAxisKey);
  const geometry = useMemo(
    () =>
      computeLineChart(chartSeries, {
        width,
        height: width < 480 ? 200 : plotHeight,
        includeZero,
        margin: { ...LAYOUT.margin, right: valueAxis.margin },
      }),
    [chartSeries, width, plotHeight, includeZero, valueAxis.margin],
  );
  const axis = useAxisLabels(
    dropRepeatedLabels(
      geometry.xTicks.map((tick) => ({
        key: String(tick.time),
        text: props.formatTime(tick.time),
        x: tick.x,
      })),
    ),
    geometry.plot.left,
    geometry.plot.left + geometry.plot.width,
    !geometry.empty,
  );
  useGeometryMorph(seriesLayer, geometry, props.updateKey, geometry.empty || valueAxis.ready);
  // A shorter period must not retain an observation or series that is no longer present.
  useEffect(() => {
    setScrubbed((current) => (current !== null && times.includes(current) ? current : null));
    setHovered(null);
    setHighlighted((current) => (props.series.some((entry) => entry.id === current) ? current : null));
  }, [props.series, times]);
  const titleId = `${props.id}-title`;
  const descriptionId = `${props.id}-description`;
  const highlight = geometry.series.some((entry) => entry.id === highlighted) ? highlighted : null;
  if (geometry.empty) {
    return (
      <figure ref={container} class="chart chart-empty">
        <figcaption class="chart-title">{props.title}</figcaption>
        <p>{props.emptyMessage}</p>
      </figure>
    );
  }
  const xByTime = new Map(
    geometry.series.flatMap((entry) => entry.points.map((point) => [point.time, point.x] as const)),
  );
  // The chart opens on the latest line observation, not on a checkpoint that happens to be newer.
  const lineTimes = new Set(
    props.series.filter((entry) => entry.markers !== true).flatMap((entry) => entry.points.map((point) => point.time)),
  );
  const lastTime = times.findLast((time) => lineTimes.has(time)) ?? times[times.length - 1];
  const available = (time: number | null): time is number =>
    time !== null &&
    (times.includes(time) || (estimateMode && time >= (times[0] ?? Infinity) && time <= (times.at(-1) ?? -Infinity)));
  const selectedTime = available(scrubbed) ? scrubbed : null;
  const hoveredTime = available(hovered) ? hovered : null;
  const activeTime = hoveredTime ?? selectedTime ?? lastTime;
  const activeX =
    activeTime === undefined
      ? undefined
      : (xByTime.get(activeTime) ?? (estimateMode ? estimateCoordinates(geometry, activeTime, 0)?.x : undefined));
  const visibleSeries = geometry.series.filter((entry) => entry.id !== "estimated-extents");
  const inspectionSeries =
    estimateMode && props.estimateObservations !== undefined && props.estimatedIntervals !== undefined
      ? estimatedInspection(visibleSeries, props.estimateObservations, props.estimatedIntervals, geometry, activeTime)
      : visibleSeries;
  const inspection = activeX !== undefined && (selectedTime !== null || hoveredTime !== null);
  const showTooltip = props.inspectionTooltip === true && inspection;
  // The date pill follows the inspected observation, and stays while the date control has keyboard focus.
  const pill =
    activeX !== undefined && activeTime !== undefined && (inspection || dateFocused)
      ? { x: activeX, text: props.formatTime(activeTime) }
      : null;
  const baseline = geometry.plot.top + geometry.plot.height;
  const baseObservation = props.formatObservation ?? props.formatTime;
  const observation = (time: number): string =>
    estimateMode && !times.includes(time) ? estimatedDateLabel(time) : baseObservation(time);
  // A date between statements is named once as estimated, beside the date rather than on every value row.
  const date =
    estimateMode && activeTime !== undefined && !times.includes(activeTime)
      ? { text: observation(activeTime), detail: "Estimated" }
      : inspectionDate(activeTime, observation, props.formatObservationDetail);
  const bucket = activeTime === undefined ? null : (props.bucketNote?.(activeTime, show) ?? null);
  const valueSummary = inspectionSeries
    .filter((entry) => !entry.muted)
    .map((entry) => {
      const point = entry.points.find((candidate) => candidate.time === activeTime);
      return `${entry.label}: ${point === undefined ? "Unavailable" : show(point.value)}${point?.detail == null ? "" : ` (${point.detail})`}`;
    })
    .join("; ");
  function resetInspection(): void {
    setScrubbed(null);
    setHovered(null);
    setHighlighted(null);
  }
  // With two lines the readout above already names them. The highlight buttons stay inline only where a legend is
  // the way to tell many lines apart; otherwise they live with the chart tools.
  const legendInline = geometry.series.filter((entry) => !entry.muted && !entry.markers).length > 2;
  const legend = (
    <ChartLegend
      series={geometry.series}
      highlight={highlight}
      onHighlight={(id) => {
        setHighlighted((current) => (current === id ? null : id));
      }}
    />
  );
  function scrubTo(event: TargetedPointerEvent<SVGSVGElement>): void {
    const box = event.currentTarget.getBoundingClientRect();
    if (box.width === 0) return;
    const x = ((event.clientX - box.left) * layout.width) / box.width;
    if (estimateMode && times.length > 1) {
      const first = times[0];
      const last = times.at(-1);
      if (first !== undefined && last !== undefined) {
        const time = dateAtChartPosition(first, last, geometry.plot.left, geometry.plot.width, x);
        if (event.pointerType === "touch" || (event.pointerType === "pen" && event.buttons !== 0)) setScrubbed(time);
        else setHovered(time);
        return;
      }
    }
    let nearest: number | null = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const [time, at] of xByTime) {
      if (Math.abs(at - x) < distance) {
        distance = Math.abs(at - x);
        nearest = time;
      }
    }
    if (event.pointerType === "touch" || (event.pointerType === "pen" && event.buttons !== 0)) setScrubbed(nearest);
    else setHovered(nearest);
  }

  return (
    <figure
      ref={container}
      class={props.controls === undefined ? "chart" : "chart chart-with-controls"}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || (selectedTime === null && hoveredTime === null && highlight === null)) return;
        event.preventDefault();
        resetInspection();
      }}
    >
      <figcaption class="chart-title" id={titleId}>
        {props.title}
        {props.axisUnit !== undefined && <span class="chart-axis-unit"> {props.axisUnit}</span>}
      </figcaption>
      {props.controls !== undefined && <div class="chart-controls">{props.controls}</div>}
      {props.estimatedIntervals !== undefined && (
        <EstimatedGapToggle checked={estimates.checked} onChange={estimates.setChecked} />
      )}
      {props.subtitle !== undefined && <p class="chart-subtitle">{props.subtitle}</p>}
      <ChartReadout
        series={inspectionSeries}
        activeTime={activeTime}
        highlight={highlight}
        observation={observation}
        show={show}
        hidden={hidden}
        formatValue={props.formatValue}
        immediate={showTooltip}
      />
      {props.bucketNote !== undefined && <p class="chart-bucket">{bucket}</p>}
      <div class="chart-plot" data-inspecting={showTooltip}>
        <svg
          ref={plot}
          class="chart-svg"
          viewBox={`0 0 ${String(layout.width)} ${String(layout.height)}`}
          role="img"
          aria-labelledby={`${titleId} ${descriptionId}`}
          onPointerMove={scrubTo}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            if (event.pointerType === "touch" || event.pointerType === "pen")
              touchStart.current = { previous: selectedTime };
            scrubTo(event);
          }}
          onPointerUp={() => {
            touchStart.current = null;
          }}
          onPointerCancel={() => {
            if (touchStart.current !== null) setScrubbed(touchStart.current.previous);
            touchStart.current = null;
            setHovered(null);
          }}
          onPointerLeave={() => {
            setHovered(null);
          }}
        >
          <desc id={descriptionId}>{props.description}</desc>
          <g class="chart-grid">
            <ChartBackdrop id={props.id} plot={geometry.plot} />
            <ChartValueAxis
              group={valueAxis.group}
              geometry={geometry}
              show={show}
              format={(value) => axisLabelText(formatAxisValue(value), hidden)}
              distinct={formatAxisValue}
            />
            <TimeAxis group={axis.group} labels={axis.labels} y={baseline + 20} pill={pill} />
          </g>
          {inspection && <ChartCrosshair id={props.id} x={activeX} top={geometry.plot.top} bottom={baseline} />}
          <g ref={seriesLayer}>
            <g class="plot-sweep">
              <ChartSeriesLayer
                id={props.id}
                plot={geometry.plot}
                series={visibleSeries}
                suppressPrimary={estimateMode}
                activeTime={activeTime}
                lastTime={lastTime}
                fillFirst={props.fillFirst === true}
                hidden={hidden}
                highlight={highlight}
              />
            </g>
          </g>
          {estimateMode && props.estimatedIntervals !== undefined && props.estimateObservations !== undefined && (
            <EstimatedGapLayer
              geometry={geometry}
              paths={props.estimatedIntervals}
              observations={props.estimateObservations}
            />
          )}
          {showTooltip && <ChartInspectionDots series={inspectionSeries} time={activeTime} highlight={highlight} />}
        </svg>
        {pill !== null && (
          <DatePill
            {...date}
            anchor={pill.x / layout.width}
            row={(baseline + 20) / layout.height}
            order={activeTime ?? 0}
          />
        )}
        {showTooltip && activeTime !== undefined && (
          <ChartInspectionTooltip
            reserveDetail={props.formatObservationDetail !== undefined}
            series={inspectionSeries}
            time={activeTime}
            anchor={activeX / layout.width}
            {...date}
            show={show}
          />
        )}
        <EstimatedDateControl
          estimated={estimateMode}
          id={props.id}
          title={props.title}
          input={dateControl}
          times={times}
          activeTime={activeTime}
          valueText={
            activeTime === undefined
              ? "No observation"
              : `${observation(activeTime)}.${bucket === null ? "" : ` ${bucket}.`} ${valueSummary}`
          }
          onFocus={() => {
            setHovered(null);
            setDateFocused(true);
          }}
          onBlur={() => {
            setDateFocused(false);
          }}
          onSelect={(time) => {
            setHovered(null);
            setScrubbed(time);
          }}
          {...(props.pageTarget === undefined ? {} : { pageTarget: props.pageTarget })}
        />
      </div>
      {legendInline && legend}
      {(props.showInspectionDetails ?? true) && (
        <ChartInspectionDetails
          id={props.id}
          title={props.title}
          {...(props.note === undefined ? {} : { note: props.note })}
          {...(legendInline ? {} : { legend })}
          toolNote="Select a legend name to highlight its line. Select it again to show all equally. The scale stays the same. Lines between statements are drawn smoothly; only the marked points are recorded values."
          resetDisabled={selectedTime === null && hoveredTime === null && highlight === null}
          onReset={() => {
            resetInspection();
            if (dateControl.current?.disabled === false) dateControl.current.focus({ preventScroll: true });
            else container.current?.focus({ preventScroll: true });
          }}
          series={props.series}
          times={times}
          primaryDate={props.formatTime}
          {...(props.formatObservationDetail === undefined ? {} : { observationDetail: props.formatObservationDetail })}
          show={show}
        />
      )}
    </figure>
  );
}
