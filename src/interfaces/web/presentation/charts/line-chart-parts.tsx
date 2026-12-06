import type { JSX, RefObject } from "preact";
import { InspectionDot } from "./inspection/chart-crosshair";
import { AreaFade, LineFade, RING_MAX_STATEMENTS, RING_RADIUS } from "./plot/chart-fades";
import { InspectionReadout } from "./inspection/inspection-readout";
import { InspectionTooltip } from "./inspection/inspection-tooltip";
import { chartArrivalClass, chartArrivalOrder } from "./motion/recipe";
import type { ChartGeometry, PlottedSeries } from "./line-chart-geometry";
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
  const items = props.series.flatMap((entry, index) => {
    if (entry.muted) return [];
    const point = entry.points.find((candidate) => candidate.time === activeTime);
    return [
      {
        key: entry.id,
        label: entry.label,
        mark: (
          <svg class="chart-swatch" viewBox="0 0 32 8" aria-hidden="true">
            {entry.markers ? (
              <rect class="checkpoint-swatch" x="12" y="0" width="8" height="8" transform="rotate(45 16 4)" />
            ) : (
              <line x1="0" x2="32" y1="4" y2="4" />
            )}
          </svg>
        ),
        className: `${styleClass(index, entry.slot)}${entry.dashed ? " dashed" : ""}`,
        highlighted: highlight === entry.id,
        // A checkpoint's place is kept where it has no value, drawn invisible, so the readout never changes size.
        reserved: entry.markers && point === undefined,
        value: point?.value ?? null,
        text: point === undefined ? "-" : show(point.value),
        note: point?.detail == null || point.role !== null ? null : point.detail,
      },
    ];
  });
  return (
    <InspectionReadout
      date={activeTime === undefined ? "" : observation(activeTime)}
      secondary={roles ? (role?.detail ?? (checkpoint ? "Value check" : "No recorded value")) : null}
      items={items}
      hidden={props.hidden}
      immediate={props.immediate}
      formatValue={props.formatValue}
    />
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
  const rows = props.series.flatMap((entry) => {
    if (entry.muted) return [];
    const point = entry.points.find(({ time }) => time === props.time);
    // A checkpoint's row is kept where it has no value, drawn invisible, so the tooltip never changes size.
    return [
      {
        key: entry.id,
        label: entry.label,
        value: point === undefined ? "Unavailable" : props.show(point.value),
        reserved: entry.markers && point === undefined,
      },
    ];
  });
  return (
    <InspectionTooltip
      anchor={props.anchor}
      text={props.text}
      detail={props.detail ?? null}
      reserveDetail={props.reserveDetail}
      rows={rows}
    />
  );
}
