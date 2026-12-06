import { memo } from "preact/compat";
import type { ComponentChildren, JSX, RefObject } from "preact";
import { useRef } from "preact/hooks";
import { AnimatedFigure } from "../animated-figure";
import { InspectionDot } from "./inspection/chart-crosshair";
import { AreaFade, LineFade, RING_MAX_STATEMENTS, RING_RADIUS } from "./plot/chart-fades";
import { useGlide } from "./motion/use-glide";
import { chartArrivalClass, chartArrivalOrder } from "./motion/recipe";
import type { ChartGeometry, ChartSeries, PlottedSeries } from "./line-chart-geometry";
import { styleClass } from "./line-chart-layout";
import { printedTickLabels } from "./axis/axis-labels";
import { VALUE_LABEL_GAP } from "./use-value-axis";

export function ChartReadout(props: {
  readonly series: readonly PlottedSeries[];
  readonly activeTime: number | undefined;
  readonly highlight: string | null;
  readonly observation: (time: number) => string;
  readonly show: (value: number) => string;
  readonly hidden: boolean;
  readonly immediate: boolean;
  readonly formatValue: (value: number) => string;
}): JSX.Element {
  const { activeTime, highlight, observation, show } = props;
  const roles = props.series.some((entry) => entry.points.some((point) => point.role !== null));
  const role = props.series
    .map((entry) => entry.points.find((point) => point.time === activeTime && point.role !== null))
    .find((point) => point !== undefined);
  const checkpoint = props.series.some(
    (entry) => entry.markers && entry.points.some((point) => point.time === activeTime),
  );
  return (
    <div class="chart-readout" aria-hidden="true">
      <span class="chart-readout-date">{activeTime === undefined ? "" : observation(activeTime)}</span>
      {roles && (
        <span class="chart-readout-date">{role?.detail ?? (checkpoint ? "Value check" : "No recorded value")}</span>
      )}
      {props.series.map((entry, index) => {
        if (entry.muted) return null;
        const point = entry.points.find((candidate) => candidate.time === activeTime);
        // A checkpoint's place is kept where it has no value, drawn invisible, so the readout never changes size.
        const reserved = entry.markers && point === undefined;
        return (
          <span
            key={entry.id}
            data-highlighted={highlight === entry.id}
            class={`chart-readout-item ${styleClass(index, entry.slot)}${entry.dashed ? " dashed" : ""}${reserved ? " reserved" : ""}`}
          >
            <span class="chart-readout-label">
              <svg class="chart-swatch" viewBox="0 0 32 8" aria-hidden="true">
                {entry.markers ? (
                  <rect class="checkpoint-swatch" x="12" y="0" width="8" height="8" transform="rotate(45 16 4)" />
                ) : (
                  <line x1="0" x2="32" y1="4" y2="4" />
                )}
              </svg>
              {entry.label}
            </span>
            <span class="chart-readout-value">
              <AnimatedFigure
                value={props.hidden || props.immediate ? null : (point?.value ?? null)}
                text={point === undefined ? "-" : show(point.value)}
                format={props.formatValue}
              />
              {point?.detail == null || point.role !== null ? "" : ` (${point.detail})`}
            </span>
          </span>
        );
      })}
    </div>
  );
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
  readonly suppressPrimary?: boolean;
}): JSX.Element {
  return (
    <>
      {props.series.map((entry, index) => {
        // A plain value line fades out at both ends; a dashed, quiet or marker series keeps its own look.
        const plain = !entry.dashed && !entry.muted && !entry.markers;
        // A ring on each statement, only for a short enough history that they stay apart.
        const ringed = plain && entry.points.length > 1 && entry.points.length <= RING_MAX_STATEMENTS;
        const fade = `${props.id}-line-fade-${String(index)}`;
        return (
          <g
            key={entry.id}
            class={`chart-series ${styleClass(index, entry.slot)}${entry.dashed ? " dashed" : ""}${entry.muted ? " muted" : ""}${ringed ? " ringed" : ""}${props.highlight !== null && props.highlight !== entry.id ? " unfocused" : ""}`}
            data-series={entry.id}
          >
            {plain && <LineFade id={fade} plot={props.plot} />}
            {props.fillFirst && index === 0 && <AreaFade id={`${props.id}-area-fade`} />}
            {(props.fillFirst && props.suppressPrimary !== true && index === 0 ? entry.areas : []).map((area) => (
              <path key={area} class="area" d={area} style={{ fill: `url(#${props.id}-area-fade)` }} />
            ))}
            {(index === 0 && props.suppressPrimary === true ? [] : entry.paths).map((path) => (
              <path
                key={path}
                class="line"
                d={path}
                fill="none"
                {...(plain ? { style: { stroke: `url(#${fade})` } } : {})}
              />
            ))}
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

export const ChartValuesTable = memo(function ChartValuesTable(props: {
  readonly id: string;
  readonly title: string;
  readonly series: readonly ChartSeries[];
  readonly times: readonly number[];
  readonly primaryDate: (time: number) => string;
  readonly observationDetail?: (time: number) => string | null;
  readonly show: (value: number) => string;
}): JSX.Element {
  const { times, show } = props;
  const headingId = `${props.id}-values-heading`;
  const valueSeries = props.series.filter((entry) => !entry.markers);
  const checkpointSeries = props.series.find((entry) => entry.markers);
  // A checkpoint is a portfolio valuation, not an additional measure. Its value
  // therefore belongs in the existing portfolio-value column.
  const checkpointTargetId = valueSeries.find((entry) => entry.id === "value")?.id ?? valueSeries[0]?.id;
  return (
    <section class="chart-values" aria-labelledby={headingId}>
      <div class="chart-values-heading">
        <h3 id={headingId}>Recorded values</h3>
        <p>Every plotted date in the selected range. A dash means no observation for that series on that date.</p>
      </div>
      <div class="chart-values-scroll" role="region" aria-label={`${props.title}: values table`} tabIndex={0}>
        <table>
          <thead>
            <tr>
              <th scope="col">Date</th>
              {valueSeries.map((entry) => (
                <th key={entry.id} scope="col">
                  {entry.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {times.map((time) => (
              <ChartValuesRow
                key={time}
                time={time}
                series={valueSeries}
                checkpointSeries={checkpointSeries}
                checkpointTargetId={checkpointTargetId}
                primaryDate={props.primaryDate}
                {...(props.observationDetail === undefined ? {} : { observationDetail: props.observationDetail })}
                show={show}
              />
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
});

function ChartValuesRow(props: {
  readonly time: number;
  readonly series: readonly ChartSeries[];
  readonly checkpointSeries: ChartSeries | undefined;
  readonly checkpointTargetId: string | undefined;
  readonly primaryDate: (time: number) => string;
  readonly observationDetail?: (time: number) => string | null;
  readonly show: (value: number) => string;
}): JSX.Element {
  const detail = props.observationDetail?.(props.time) ?? "";
  const checkpoint = props.checkpointSeries?.points.find((point) => point.time === props.time);
  const role = props.series
    .map((entry) => entry.points.find((point) => point.time === props.time && point.role !== undefined))
    .find((point) => point !== undefined);
  return (
    <tr>
      <th scope="row">
        <ChartDate label={props.primaryDate(props.time)} />
        {detail !== "" && <span class="chart-date-detail">{detail}</span>}
        {role?.detail !== undefined && <span class="chart-date-detail">{role.detail}</span>}
      </th>
      {props.series.map((entry) => {
        const point =
          entry.points.find((candidate) => candidate.time === props.time) ??
          (entry.id === props.checkpointTargetId ? checkpoint : undefined);
        return (
          <td key={entry.id} data-label={entry.label}>
            {point?.value === undefined || point.value === null ? "-" : props.show(point.value)}
          </td>
        );
      })}
    </tr>
  );
}

/** Keeps abbreviated month and year in fixed visual columns while retaining their natural spoken order. */
export function ChartDate(props: { readonly label: string }): JSX.Element {
  const date = /^(.*) (\d{2})$/.exec(props.label);
  if (date === null) return <span class="chart-date-primary">{props.label}</span>;
  return (
    <span class="chart-date-primary">
      <span>{date[1]}</span>
      <span class="chart-date-year">{date[2]}</span>
    </span>
  );
}

/** Supporting controls and the complete, accessible data view for a line chart. */
export function ChartInspectionDetails(props: {
  readonly id: string;
  readonly title: string;
  readonly note?: string;
  readonly legend?: ComponentChildren;
  readonly resetDisabled: boolean;
  readonly onReset: () => void;
  readonly series: readonly ChartSeries[];
  readonly times: readonly number[];
  readonly primaryDate: (time: number) => string;
  readonly observationDetail?: (time: number) => string | null;
  readonly show: (value: number) => string;
}): JSX.Element {
  return (
    <details class="chart-table">
      <summary>Chart tools and values</summary>
      <div class="chart-tools">
        <div class="chart-tools-heading">
          <h3>Chart tools</h3>
          {props.note !== undefined && <p class="chart-note">{props.note}</p>}
        </div>
        {props.legend}
        <div class="chart-inspection-actions">
          <button class="quiet-action chart-reset" type="button" disabled={props.resetDisabled} onClick={props.onReset}>
            Reset chart inspection
          </button>
          <span class="hint" id={`${props.id}-inspection-help`}>
            Explore dates with the slider. Escape resets inspection.
          </span>
        </div>
        <p class="chart-tool-note">
          Select a legend name to highlight its line. Select it again to show all equally. The scale stays the same.
          Lines between statements are drawn smoothly; only the marked points are recorded values.
        </p>
      </div>
      <ChartValuesTable
        id={props.id}
        title={props.title}
        series={props.series}
        times={props.times}
        primaryDate={props.primaryDate}
        {...(props.observationDetail === undefined ? {} : { observationDetail: props.observationDetail })}
        show={props.show}
      />
    </details>
  );
}

export function ChartValueAxis(props: {
  readonly group: RefObject<SVGGElement | null>;
  readonly geometry: ChartGeometry;
  readonly format: (value: number) => string;
  /** The tick's label as it reads when amounts are shown, so neighbours that round to the same label print once. */
  readonly distinct: (value: number) => string;
  readonly show: (value: number) => string;
}): JSX.Element {
  const { plot, yTicks } = props.geometry;
  const edge = plot.left + plot.width;
  const printed = printedTickLabels(yTicks.map((tick) => props.distinct(tick.value)));
  return (
    <g ref={props.group} class="chart-value-axis">
      {yTicks.map((tick, index) => (
        <g key={tick.value}>
          {printed[index] === true && (
            <text
              class="chart-tick"
              x={edge + VALUE_LABEL_GAP}
              y={tick.y}
              text-anchor="start"
              dominant-baseline="middle"
            >
              <title>{props.show(tick.value)}</title>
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
            className={`${styleClass(index, entry.slot)}${entry.dashed ? " dashed" : ""}`}
            highlighted={props.highlight === null || props.highlight === entry.id}
            point={entry.points.find(({ time }) => time === props.time)}
          />
        ),
      )}
    </g>
  );
}

export function ChartInspectionTooltip(props: {
  /** The date can run to a second line (an export date), so two lines are always kept for it. */
  readonly reserveDetail: boolean;
  readonly series: readonly PlottedSeries[];
  readonly time: number;
  readonly anchor: number;
  readonly text: string;
  readonly detail?: string | null;
  readonly show: (value: number) => string;
}): JSX.Element {
  const tip = useRef<HTMLDivElement>(null);
  // Laid out exactly beside the observation; moving to the next one glides the drawing, and the values change at once.
  useGlide(tip, (node) => (node instanceof HTMLElement ? { x: node.offsetLeft, y: node.offsetTop } : null));
  return (
    <div
      ref={tip}
      class="chart-inspection-tooltip"
      aria-hidden="true"
      data-side={props.anchor < 0.5 ? "right" : "left"}
      data-reserve-detail={props.reserveDetail}
      style={{ "--chart-inspection-anchor": `${String(props.anchor * 100)}%` }}
    >
      <span class="chart-inspection-date">
        {props.text}
        {props.detail != null && <span class="date-pill-detail">{props.detail}</span>}
      </span>
      {props.series.map((entry) => {
        const point = entry.points.find(({ time }) => time === props.time);
        if (entry.muted) return null;
        // A checkpoint's row is kept where it has no value, drawn invisible, so the tooltip never changes size.
        return (
          <div
            key={entry.id}
            class={entry.markers && point === undefined ? "chart-inspection-value reserved" : "chart-inspection-value"}
          >
            <span>{entry.label}</span>
            <strong>{point === undefined ? "Unavailable" : props.show(point.value)}</strong>
          </div>
        );
      })}
    </div>
  );
}
