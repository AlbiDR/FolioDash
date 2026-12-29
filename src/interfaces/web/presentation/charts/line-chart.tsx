import "./chart-inspection.css";
import { AxisVeil } from "./axis/axis-veil";
import { useValueAxis } from "./use-value-axis";
import { dropRepeatedLabels } from "./axis/axis-labels";
import { DatePill } from "./axis/date-pill";
import { TimeAxis } from "./axis/time-axis";
import { useAxisLabels } from "./axis/use-axis-labels";
import type { JSX } from "preact";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { usePrivacy } from "../privacy/privacy";
import { visibleFormatter } from "../privacy/privacy-choice";
import { type ChartSeries, computeLineChart, unplotted } from "./line-chart-geometry";
import { LAYOUT, latestLineTime, nearestTime, positionsByTime } from "./line-chart-layout";
import { EmptyNote } from "../../shared/ui/empty-note";
import { ShowWhen } from "../../shared/ui/show-when";
import { ResetView } from "../../shared/controls/actions/reset-view";
import { ChartHighlightDetails, ChartLegend } from "./chart-legend";
import { estimateCoordinates, estimatedInspection } from "./estimate/estimated-gap-layer";
import { useFilledGeometry, useFilledInputs } from "./estimate/use-filled-line";
import type { EstimatedGapPath } from "./estimate/estimated-gap";
import {
  ChartReadout,
  describeValues,
  ChartValueAxis,
  ChartInspectionDots,
  ChartInspectionTooltip,
  ChartSeriesLayer,
  PlotClip,
} from "./line-chart-parts";
import { marketDayAt } from "./estimate/market-day";
import { estimatedName } from "./estimate/use-estimated-inputs";
import { InspectionTooltip } from "./inspection/inspection-tooltip";
import { ReadingFade } from "./inspection/reading-fade";
import { ChartCrosshair } from "./inspection/chart-crosshair";
import { useLabelsAside } from "./inspection/use-labels-aside";
import { usePlotScrub } from "./inspection/use-plot-scrub";
import { nearestLine } from "./inspection/nearest-line";
import { NO_HOLDING, type ObservationName, spokenName } from "./inspection/observation-name";
import { ChartDateControl } from "./chart-date-control";
import { ChartInspectionDetails } from "./inspection/inspection-details";
import { type ChartRangeChoice, chartControls } from "./chart-controls";
import { type ChartIntervalChoice, PointStep } from "./choices/line-options";

import { ChartBackdrop } from "./plot/chart-fades";
import { useChartSize } from "./sizing/use-chart-size";
import { useGeometryMorph } from "./motion/use-geometry-morph";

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
  readonly series: readonly ChartSeries[];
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
  /** Drawn in place of the readout, told which line is highlighted, for a legend that always shows the latest figures. */
  readonly figures?: (state: { readonly highlight: string | null }) => JSX.Element;
  /** Text under the highlight buttons of a chart without tools. */
  readonly highlightNote?: string;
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
   * `"line"`, for a chart of many lines: the card and the mark belong to one line, the one pointed at or tapped, so any
   * line says its name. While dates are explored from the keyboard it is the highlighted line.
   */
  readonly inspectionTooltip?: boolean | "line";
  /** What the active point stands for (a week's statements and range), spoken by the date control. `show` masks amounts. */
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
 *
 * @catalogue Charts
 * @instead an SVG line drawn by hand or a chart library
 */
export function LineChart(props: LineChartProps): JSX.Element {
  const hidden = usePrivacy() && props.revealsNoAmount !== true;
  const plot = useRef<SVGSVGElement>(null);
  const seriesLayer = useRef<SVGGElement>(null);
  const seriesFrame = useRef<SVGGElement>(null);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const [dateFocused, setDateFocused] = useState(false);
  const line = useFilledInputs(props.series, props.estimatedIntervals, props.estimateObservations);
  const { enabled: estimateMode, everyDay, chartSeries, listed, times, seriesTimes } = line;
  const dateControl = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLElement>(null);
  const fillHeight = props.fillHeight === true;
  const show = useMemo(() => visibleFormatter(hidden, props.formatValue), [hidden, props.formatValue]);
  const { width, filledHeight } = useChartSize(container, plot, fillHeight, 200, LAYOUT.height, props.matchHeight);
  const plotHeight = fillHeight && filledHeight !== null ? filledHeight : LAYOUT.height;
  // A plot narrower than 480 pixels is a phone's, drawn at 200 high, unless its card height is set beside a neighbour.
  const narrowHeight = props.matchHeight !== undefined && filledHeight !== null ? filledHeight : 200;
  const drawnHeight = width < 480 ? narrowHeight : plotHeight;
  const layout = { ...LAYOUT, width, height: drawnHeight };
  // Drawing geometry depends only on the series and the axis choice, so reading values by hovering does not redo it.
  const includeZero = props.includeZero ?? false;
  const zeroFloor = props.zeroFloor === true;
  const formatAxisValue = props.formatAxisValue ?? props.formatValue;
  const valueAxisKey = useMemo(
    () => ({
      series: chartSeries,
      includeZero: includeZero || zeroFloor,
      formatAxisValue,
    }),
    [chartSeries, includeZero, zeroFloor, formatAxisValue],
  );
  const valueAxis = useValueAxis(valueAxisKey);
  const geometry = useMemo(
    () =>
      computeLineChart(chartSeries, {
        width,
        height: drawnHeight,
        includeZero,
        zeroFloor,
        margin: { ...LAYOUT.margin, right: valueAxis.margin },
        rounded: !line.offered,
      }),
    [chartSeries, width, plotHeight, includeZero, zeroFloor, valueAxis.margin, line.offered],
  );
  // A period with nothing to plot has no drawing of its own: the last one stays, unseen, so it can fade out and the next
  // period goes on from it.
  const last = useRef(geometry);
  if (!geometry.empty) last.current = geometry;
  const drawn = last.current;
  const ticks = drawn.yTicks.map((tick) => tick.value);
  const axisLabel = (value: number): string => formatAxisValue(value, ticks);
  valueAxis.labels.current = ticks.map(axisLabel);
  const axis = useAxisLabels(
    dropRepeatedLabels(
      drawn.xTicks.map((tick) => ({
        key: String(tick.time),
        text: props.formatTime(tick.time),
        x: tick.x,
      })),
    ),
    drawn.plot.left,
    drawn.plot.left + drawn.plot.width,
    !drawn.empty,
  );
  // Another point step is another line, on axes of its own, so it morphs like a period change.
  const clipId = `${props.id}-plot-clip`;
  useGeometryMorph(
    seriesLayer,
    drawn,
    `${props.updateKey ?? ""} ${props.interval?.value ?? ""}`,
    drawn.empty || valueAxis.ready,
    seriesFrame,
    clipId,
    { value: valueAxis.group, time: axis.group, id: props.id, hidden },
  );
  const along = useFilledGeometry(geometry, props.estimatedIntervals, props.estimateObservations, estimateMode, times);
  const filled = useRef(along.filled);
  if (!geometry.empty) filled.current = along.filled;
  const xByTime = positionsByTime(geometry.series);
  // A filled line reads the day under the pointer; otherwise the reading lands on the nearest recorded point.
  const namesOneLine = props.inspectionTooltip === "line";
  const [pointedLine, setPointedLine] = useState<string | null>(null);
  const scrub = usePlotScrub<number>({
    width: layout.width,
    pick: (x, timeStamp, y, held) => {
      const time = along.timeAt(x, timeStamp) ?? nearestTime(xByTime, x, held);
      const line = held === null ? null : pointedLine; // A new reading starts with none, whatever the last one named.
      if (namesOneLine) setPointedLine(nearestLine(geometry.series, times, time, { x, y }, line));
      return time;
    },
    onLeave: () => {
      along.release();
    },
  });
  const { hovered, selected: scrubbed, setHovered, setSelected: setScrubbed } = scrub;
  useLabelsAside(plot, hovered !== null || scrubbed !== null || dateFocused);
  // A shorter period must not retain an observation or series that is no longer present.
  useEffect(() => {
    setScrubbed((current) => (current !== null && times.includes(current) ? current : null));
    setHovered(null);
    setHighlighted((current) => (props.series.some((entry) => entry.id === current) ? current : null));
  }, [props.series, times]);
  const titleId = `${props.id}-title`;
  const descriptionId = `${props.id}-description`;
  const plotted = geometry.empty ? chartSeries.map(unplotted) : geometry.series;
  const highlight = plotted.some((entry) => entry.id === highlighted) ? highlighted : null;
  // Moving over the chart changes nothing in them. They are drawn again with the plot, whose size their rows follow, and
  // with privacy, which changes how wide an amount is.
  const drawFigures = props.figures;
  const figures = useMemo(() => drawFigures?.({ highlight }), [drawFigures, highlight, geometry, hidden]);
  if (geometry.empty && props.range === undefined) {
    return (
      <figure ref={container} class="chart chart-empty">
        <figcaption class="chart-title">{props.title}</figcaption>
        <div class="chart-empty-box">
          <EmptyNote icon="portfolio">{props.emptyMessage}</EmptyNote>
        </div>
      </figure>
    );
  }
  // The chart opens on the latest line observation, not on a checkpoint that happens to be newer.
  const lastTime = latestLineTime(props.series, times);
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
  const visibleSeries = plotted.filter((entry) => entry.id !== "estimated-extents");
  const inspectionSeries =
    estimateMode && props.estimateObservations !== undefined && props.estimatedIntervals !== undefined
      ? estimatedInspection(visibleSeries, props.estimateObservations, props.estimatedIntervals, geometry, activeTime)
      : visibleSeries;
  const inspection = activeX !== undefined && (selectedTime !== null || hoveredTime !== null);
  // On a chart of many lines the card and the mark are of one line: the one pointed at, or the highlighted one while the
  // keyboard explores the dates. They are absent where that line has no value.
  const readLine = visibleSeries.find((entry) => entry.id === (hoveredTime === null ? highlight : pointedLine));
  const lineRead = readLine?.points.some((point) => point.time === activeTime) === true ? readLine.id : undefined;
  const showTooltip = inspection && (namesOneLine ? lineRead !== undefined : props.inspectionTooltip === true);
  // The date pill follows the inspected observation, and stays while the date control has keyboard focus.
  const pill = activeX !== undefined && activeTime !== undefined && (inspection || dateFocused) ? { x: activeX } : null;
  const baseline = geometry.plot.top + geometry.plot.height;
  const readFrom = [geometry, show];
  const read = { series: inspectionSeries, only: namesOneLine ? lineRead : undefined };
  // A day between statements is named as a market day or as estimated, in the same shape as a statement or a checkpoint.
  const plainName = (time: number): ObservationName =>
    estimateMode && (!times.includes(time) || marketDayAt(props.estimatedIntervals, time) !== null)
      ? estimatedName(time, props.estimatedIntervals)
      : (props.nameObservation?.(time) ?? {
          date: props.formatTime(time),
          kind: null,
        });
  const nameOf = (time: number): ObservationName =>
    props.idleAt?.(time) === true ? { ...plainName(time), kind: NO_HOLDING } : plainName(time);
  // Where nothing is held there is no value to read: no dots, no values card, and the spoken value says so.
  const idleNow = activeTime !== undefined && props.idleAt?.(activeTime) === true;
  const idleReading = idleNow ? (props.idleReading?.(activeTime) ?? null) : null;
  const observation = (time: number): string => spokenName(nameOf(time));
  const name = activeTime === undefined ? null : nameOf(activeTime);
  // Each fact is shown once while reading: the values card says what, the date pill says when (the readout names no
  // date). Where the chart has a card, the readout above keeps the latest observation instead of repeating its values.
  const readoutTime = (props.inspectionTooltip ?? false) === false ? activeTime : lastTime;
  // Where observations have kinds, every popup keeps the kind's line, so moving between kinds never resizes them.
  const reserveKind = props.nameObservation !== undefined || line.offered;
  const date = {
    text: name?.date ?? "",
    day: name?.day,
    detail: name?.kind ?? null,
  };
  const details = reserveKind
    ? [
        ...new Set(
          [...times, ...seriesTimes]
            .map((time) => nameOf(time).kind ?? "")
            .concat(estimateMode ? ["Estimated"] : [])
            .concat(props.idleAt === undefined ? [] : [NO_HOLDING]),
        ),
      ]
    : undefined;
  const bucket = activeTime === undefined ? null : (props.bucketNote?.(activeTime, show) ?? null);
  const valueSummary = idleNow ? NO_HOLDING : describeValues(inspectionSeries, activeTime, show);
  function resetInspection(): void {
    setScrubbed(null);
    setHovered(null);
    setHighlighted(null);
  }
  // The readout above already names every line, so the legend is only the highlight buttons. They live with the
  // chart tools, or in a disclosure of their own where a chart offers no tools, never as a second list of names.
  const tools = props.showInspectionDetails ?? true;
  const legend = (
    <ChartLegend
      series={plotted}
      highlight={highlight}
      onHighlight={(id) => {
        setHighlighted((current) => (current === id ? null : id));
      }}
    />
  );
  return (
    <figure
      ref={container}
      // In the markup, not set by the sizing hook's effect: a neighbour measured before that effect ran read this card's
      // unsized box and took a height it gave back a frame later, after the page had appeared.
      data-match-height={props.matchHeight}
      class={props.range === undefined && props.interval === undefined ? "chart" : "chart chart-with-controls"}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || (selectedTime === null && hoveredTime === null && highlight === null)) return;
        // In the panel of the chart's lines, Escape closes the panel and keeps the line just highlighted there.
        if (event.target instanceof Element && event.target.closest("dialog") !== null) return;
        event.preventDefault();
        resetInspection();
      }}
    >
      <figcaption class="chart-title" id={titleId}>
        {props.title}
      </figcaption>
      {props.interval !== undefined && <PointStep interval={props.interval} />}
      {/* A pinned date or a highlighted line is a chosen view; a passing pointer is not, so it does not raise the reset. */}
      <ResetView
        class="chart-reset-view"
        active={selectedTime !== null || highlight !== null}
        label="Reset chart inspection"
        onReset={() => {
          resetInspection();
          if (dateControl.current?.disabled === false) dateControl.current.focus({ preventScroll: true });
          else container.current?.focus({ preventScroll: true });
        }}
      />
      {props.subtitle !== undefined && <p class="chart-subtitle">{props.subtitle}</p>}
      {figures ?? (
        <ChartReadout
          series={readoutTime === activeTime ? inspectionSeries : visibleSeries}
          activeTime={readoutTime}
          highlight={highlight}
          show={show}
          hidden={hidden}
          formatValue={props.formatValue}
        />
      )}
      {props.range !== undefined && <div class="chart-controls">{chartControls(props.range)}</div>}
      <div class="chart-plot" data-inspecting={showTooltip} data-empty={geometry.empty ? "" : undefined}>
        <svg
          ref={plot}
          class="chart-svg"
          viewBox={`0 0 ${String(layout.width)} ${String(layout.height)}`}
          role="img"
          aria-labelledby={`${titleId} ${descriptionId}`}
          {...scrub.handlers}
        >
          <desc id={descriptionId}>{props.description}</desc>
          <g class="chart-grid">
            <ChartBackdrop id={props.id} plot={geometry.plot} />
            <ChartValueAxis
              group={valueAxis.group}
              geometry={drawn}
              right={layout.width}
              hidden={hidden}
              label={axisLabel}
            />
            <TimeAxis group={axis.group} labels={axis.labels} y={baseline + 18} />
          </g>
          <ReadingFade as="g" show={inspection} from={readFrom}>
            {inspection && <ChartCrosshair x={activeX} top={geometry.plot.top} bottom={baseline} />}
          </ReadingFade>
          <PlotClip id={clipId} plot={geometry.plot} />
          <g ref={seriesFrame} class="chart-lines">
            <g ref={seriesLayer}>
              <g class="plot-sweep">
                <ChartSeriesLayer
                  id={props.id}
                  plot={geometry.plot}
                  series={drawn.series.filter((entry) => entry.id !== "estimated-extents")}
                  filled={filled.current}
                  activeTime={activeTime}
                  lastTime={lastTime}
                  fillFirst={props.fillFirst === true}
                  hidden={hidden}
                  highlight={highlight}
                  many={namesOneLine}
                  {...(props.rings === undefined ? {} : { rings: props.rings })}
                  {...(props.idleAt === undefined ? {} : { idleAt: props.idleAt })}
                />
              </g>
            </g>
          </g>
          <ReadingFade as="g" show={showTooltip && !idleNow} from={readFrom}>
            <ChartInspectionDots {...read} time={activeTime} highlight={highlight} />
          </ReadingFade>
        </svg>
        <AxisVeil axis={valueAxis.group} hidden={hidden} label={axisLabel} />
        <ReadingFade as="div" show={pill !== null} from={readFrom}>
          {pill !== null && (
            <DatePill
              {...date}
              reserveDetail={reserveKind}
              details={details}
              anchor={pill.x / layout.width}
              order={activeTime ?? 0}
            />
          )}
        </ReadingFade>
        <ReadingFade as="div" show={showTooltip && (!idleNow || idleReading !== null)} from={readFrom}>
          {showTooltip && idleNow && idleReading !== null && (
            <InspectionTooltip
              anchor={activeX / layout.width}
              rows={[{ key: "idle", label: idleReading.label, value: show(idleReading.value) }]}
            />
          )}
          {showTooltip && !idleNow && activeTime !== undefined && (
            <ChartInspectionTooltip {...read} time={activeTime} anchor={activeX / layout.width} show={show} />
          )}
        </ReadingFade>
        <ShowWhen class="chart-plot-note" value={geometry.empty}>
          <EmptyNote icon="portfolio">{props.emptyMessage}</EmptyNote>
        </ShowWhen>
        <ChartDateControl
          id={props.id}
          title={props.title}
          // A line read on any day between statements still steps between points with PageUp and PageDown.
          scale={everyDay ? "days" : "observations"}
          input={dateControl}
          times={everyDay ? times : seriesTimes}
          {...(everyDay ? { pageTimes: seriesTimes } : {})}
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
      {!tools && <ChartHighlightDetails legend={legend} note={props.highlightNote} />}
      {tools && (
        <ChartInspectionDetails
          id={props.id}
          title={props.title}
          {...(props.note === undefined ? {} : { note: props.note })}
          legend={legend}
          toolNote="Select a legend name to highlight its line. Select it again to show all equally. The scale stays the same. Lines between statements are drawn smoothly; only the marked points are recorded values."
          series={listed}
          times={seriesTimes}
          nameObservation={nameOf}
          show={show}
        />
      )}
    </figure>
  );
}
