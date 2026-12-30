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
import { computeLineChart, unplotted } from "./line-chart-geometry";
import { LAYOUT, latestLineTime, nearestTime, positionsByTime } from "./line-chart-layout";
import { EmptyNote } from "../../shared/ui/empty-note";
import { ShowWhen } from "../../shared/ui/show-when";
import { ResetView } from "../../shared/controls/actions/reset-view";
import { ChartLegend, ChartLinesDetails } from "./chart-legend";
import { estimateCoordinates, estimatedInspection } from "./estimate/estimated-gap-layer";
import { useFilledGeometry, useFilledInputs } from "./estimate/use-filled-line";
import type { LineChartProps } from "./line-chart-props";
import { useCloseUp } from "./estimate/use-close-up";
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
import { estimatedName, pointName } from "./estimate/use-estimated-inputs";
import { InspectionTooltip } from "./inspection/inspection-tooltip";
import { ReadingFade } from "./inspection/reading-fade";
import { ChartCrosshair } from "./inspection/chart-crosshair";
import { useLabelsAside } from "./inspection/use-labels-aside";
import { usePlotScrub } from "./inspection/use-plot-scrub";
import { nearestLine } from "./inspection/nearest-line";
import { usePickedLines } from "./inspection/use-picked-lines";
import { NO_HOLDING, type ObservationName, spokenName } from "./inspection/observation-name";
import { ChartDateControl } from "./chart-date-control";
import { ChartInspectionDetails } from "./inspection/inspection-details";
import { chartControls } from "./chart-controls";
import { PointStep } from "./choices/line-options";

import { ChartBackdrop } from "./plot/chart-fades";
import { useChartSize } from "./sizing/use-chart-size";
import { useGeometryMorph } from "./motion/use-geometry-morph";
import { curveValue } from "./curve/daily-curve";
import { useCurveMotion } from "./curve/use-curve-motion";
import { useCurveScene, withCurveExtent } from "./curve/use-curve-scene";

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
  const namesOneLine = props.inspectionTooltip === "line";
  const { picked, pick, clear, fit: pickedFit } = usePickedLines(props.series, namesOneLine);
  const [dateFocused, setDateFocused] = useState(false);
  const line = useFilledInputs(props.series, props.estimatedIntervals, props.estimateObservations);
  const { enabled: estimateMode, everyDay, listed, times, stops, seriesTimes } = line;
  const near = useCloseUp(props, line.chartSeries, picked, pickedFit);
  const { drawnOnly } = near;
  const curves = props.curves ?? null;
  const { chartSeries, fit } = useMemo(
    () => withCurveExtent(near.chartSeries, curves, near.fit, drawnOnly),
    [near.chartSeries, near.fit, curves, drawnOnly],
  );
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
      fit,
    }),
    [chartSeries, includeZero, zeroFloor, formatAxisValue, fit],
  );
  const valueAxis = useValueAxis(valueAxisKey);
  const geometry = useMemo(
    () =>
      computeLineChart(chartSeries, {
        width,
        height: drawnHeight,
        includeZero,
        zeroFloor,
        fit,
        margin: { ...LAYOUT.margin, right: valueAxis.margin },
        rounded: !line.offered,
        pointsOnly: curves !== null,
      }),
    [chartSeries, width, plotHeight, includeZero, zeroFloor, fit, valueAxis.margin, line.offered, curves],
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
  // Another point step is another line, on axes of its own, so it morphs like a period change; so do other picked lines.
  const clipId = `${props.id}-plot-clip`;
  const viewKey = `${props.updateKey ?? ""} ${props.interval?.value ?? ""} ${[...(fit ?? [])].join()}`;
  const layoutReady = drawn.empty || valueAxis.ready;
  const scene = useCurveScene(
    curves,
    chartSeries,
    drawn,
    zeroFloor && fit === undefined,
    props.idleAt,
    props.marksDays,
  );
  useCurveMotion({
    layer: seriesLayer,
    frame: seriesFrame,
    clip: clipId,
    scene,
    geometry: drawn,
    updateKey: viewKey,
    ready: layoutReady,
    axes: { value: valueAxis.group, time: axis.group },
    hidden,
  });
  useGeometryMorph(
    seriesLayer,
    drawn,
    // A chart with a curve moves by its view alone.
    scene === null ? viewKey : "",
    layoutReady,
    seriesFrame,
    clipId,
    { value: valueAxis.group, time: axis.group, id: props.id, hidden },
  );
  const along = useFilledGeometry(
    geometry,
    props.estimatedIntervals,
    props.estimateObservations,
    estimateMode,
    times,
    curves !== null,
  );
  const filled = useRef(along.filled);
  if (!geometry.empty) filled.current = along.filled;
  const xByTime = positionsByTime(geometry.series);
  // A filled line reads the day under the pointer; otherwise the reading lands on the nearest recorded point.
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
  }, [props.series, times]);
  const titleId = `${props.id}-title`;
  const descriptionId = `${props.id}-description`;
  const plotted = geometry.empty ? chartSeries.map(unplotted) : geometry.series;
  // Moving over the chart changes nothing in them. They are drawn again with the plot, whose size their rows follow, and
  // with privacy, which changes how wide an amount is.
  const drawFigures = props.figures;
  const figures = useMemo(() => drawFigures?.({ picked }), [drawFigures, picked, geometry, hidden]);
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
  const lastTime = latestLineTime(chartSeries, times);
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
  const main = curves?.get("value");
  const inspectionSeries =
    estimateMode && props.estimateObservations !== undefined && props.estimatedIntervals !== undefined
      ? estimatedInspection(
          visibleSeries,
          props.estimateObservations,
          props.estimatedIntervals,
          geometry,
          activeTime,
          main === undefined ? undefined : (time) => curveValue(main, time),
        )
      : visibleSeries;
  const inspection = activeX !== undefined && (selectedTime !== null || hoveredTime !== null);
  // On a chart of many lines the card and the marks are of the picked lines, or of the one pointed at while none is
  // picked. They are absent where none of those has a value.
  const pointedAt = hoveredTime === null || pointedLine === null ? [] : [pointedLine];
  const linesRead = picked.size > 0 ? [...picked] : pointedAt;
  const anyRead = visibleSeries.some(
    (entry) => linesRead.includes(entry.id) && entry.points.some((point) => point.time === activeTime),
  );
  const showTooltip = inspection && (namesOneLine ? anyRead : props.inspectionTooltip === true);
  // The date pill follows the inspected observation, and stays while the date control has keyboard focus.
  const pill = activeX !== undefined && activeTime !== undefined && (inspection || dateFocused) ? { x: activeX } : null;
  const baseline = geometry.plot.top + geometry.plot.height;
  const readFrom = [geometry, show];
  const read = {
    series: inspectionSeries,
    only: namesOneLine ? linesRead : undefined,
  };
  // A day between statements is named as a market day or as estimated, in the same shape as a statement or a checkpoint.
  const plainName = (time: number): ObservationName =>
    estimateMode && (!times.includes(time) || marketDayAt(props.estimatedIntervals, time) !== null)
      ? estimatedName(time, props.estimatedIntervals)
      : (pointName(props.estimateObservations, time) ??
        props.nameObservation?.(time) ?? {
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
  const valueSummary = idleNow ? NO_HOLDING : describeValues(inspectionSeries, activeTime, show, pickedFit);
  function resetInspection(): void {
    setScrubbed(null);
    setHovered(null);
    clear();
  }
  // The readout above already names every line, so the legend is only the lines to pick from. They live with the
  // chart tools, or in a disclosure of their own where a chart offers no tools, never as a second list of names.
  const tools = props.showInspectionDetails ?? true;
  const legend = <ChartLegend series={plotted} picked={picked} onPick={pick} />;
  return (
    <figure
      ref={container}
      // In the markup, not set by the sizing hook's effect: a neighbour measured before that effect ran read this card's
      // unsized box and took a height it gave back a frame later, after the page had appeared.
      data-match-height={props.matchHeight}
      class={props.range === undefined && props.interval === undefined ? "chart" : "chart chart-with-controls"}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || (selectedTime === null && hoveredTime === null && picked.size === 0)) return;
        // In the panel of the chart's lines, Escape closes the panel and keeps the lines just picked there.
        if (event.target instanceof Element && event.target.closest("dialog") !== null) return;
        event.preventDefault();
        resetInspection();
      }}
    >
      <figcaption class="chart-title" id={titleId}>
        {props.title}
      </figcaption>
      {props.interval !== undefined && <PointStep interval={props.interval} />}
      {/* A pinned date and picked lines are a chosen view; a passing pointer is not, so it does not raise the reset. */}
      <ResetView
        class="chart-reset-view"
        active={selectedTime !== null || picked.size > 0}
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
          picked={picked}
          drawnOnly={drawnOnly}
          show={show}
          hidden={hidden}
          formatValue={props.formatValue}
        />
      )}
      {props.range !== undefined && (
        <div class="chart-controls">
          {chartControls(props.range)}
          {props.periodFigures}
        </div>
      )}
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
          <PlotClip id={clipId} plot={geometry.plot} ownEdges={scene !== null} />
          <g ref={seriesFrame} class="chart-lines" data-fitted={fit === undefined ? undefined : ""}>
            <g ref={seriesLayer}>
              <g class="plot-sweep">
                <ChartSeriesLayer
                  id={props.id}
                  plot={geometry.plot}
                  series={drawn.series.filter((entry) => entry.id !== "estimated-extents")}
                  filled={filled.current}
                  scene={scene}
                  activeTime={activeTime}
                  lastTime={lastTime}
                  fillFirst={props.fillFirst === true}
                  hidden={hidden}
                  picked={fit ?? picked}
                  many={namesOneLine}
                  {...(props.rings === undefined ? {} : { rings: props.rings })}
                  {...(props.idleAt === undefined ? {} : { idleAt: props.idleAt })}
                />
              </g>
            </g>
          </g>
          <ReadingFade as="g" show={showTooltip && !idleNow} from={readFrom}>
            <ChartInspectionDots {...read} drawnOnly={drawnOnly} time={activeTime} picked={picked} />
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
              rows={[
                {
                  key: "idle",
                  label: idleReading.label,
                  value: show(idleReading.value),
                },
              ]}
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
          times={stops}
          {...(everyDay ? { pageTimes: seriesTimes } : {})}
          activeTime={activeTime}
          valueText={activeTime === undefined ? "No observation" : `${observation(activeTime)}. ${valueSummary}`}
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
      {!tools && <ChartLinesDetails legend={legend} note={props.linesNote} />}
      {tools && (
        <ChartInspectionDetails
          id={props.id}
          title={props.title}
          {...(props.note === undefined ? {} : { note: props.note })}
          legend={legend}
          toolNote="Pick one or more lines to make them stand out. The scale stays the same. Lines between points are drawn smoothly, and a point that is an estimate says so."
          series={listed}
          times={seriesTimes}
          nameObservation={nameOf}
          show={show}
        />
      )}
    </figure>
  );
}
