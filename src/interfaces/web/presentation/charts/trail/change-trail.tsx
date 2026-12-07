import type { JSX } from "preact";
import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import {
  type IsoDate,
  formatDateDigits,
  formatDateLong,
  formatDateShort,
  toSpreadsheetSerial,
} from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { usePrivacy } from "../../privacy/privacy";
import { amountText } from "../../privacy/privacy-choice";
import { DatePill } from "../axis/date-pill";
import { ChartDateControl } from "../chart-date-control";
import { ChartCrosshair, InspectionDot } from "../inspection/chart-crosshair";
import { usePlotScrub } from "../inspection/use-plot-scrub";
import { useChartSize } from "../sizing/use-chart-size";
import { nearestPoint, trailGeometry } from "./trail-geometry";
import "../chart-inspection.css";
import "./change-trail.css";
import { toneClass } from "../../tone";

/** The trail's drawing height, in pixels; its width is the card's. */
const HEIGHT = 56;
/** Room inside the drawing for the end marks and the reading dot's halo. */
const INSET = 6;

/**
 * How one change built up, statement by statement: it starts on the zero line at the statement it is measured from
 * and ends exactly on the figure beside it. Above zero is gain and below is loss, whatever the figure's own sign, so a
 * change that dipped before recovering shows the dip. It is read like every other chart, with the shared crosshair,
 * dot, date pill and date control, and the same pointer reading as the line charts; a reading always lands on a
 * recorded statement, and the line between statements is a straight join that is never offered as one.
 */
export function ChangeTrail(props: {
  /** Names the change, such as "Year to date". */
  readonly label: string;
  readonly points: readonly {
    readonly date: IsoDate;
    readonly change: EuroCents;
  }[];
  /** The date the comparison aimed for when the nearest statement is a few days away from it. */
  readonly target?: IsoDate | null | undefined;
  /** Clears the reading each time it changes, for a reset shared by the trails in one card. */
  readonly resetSignal?: number | undefined;
  /** Told whether the trail is being read, so a shared reset knows when there is anything to reset. */
  readonly onReading?: ((reading: boolean) => void) | undefined;
}): JSX.Element | null {
  const id = `trail${useId()}`;
  const hidden = usePrivacy();
  const box = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const dateControl = useRef<HTMLInputElement>(null);
  const { width } = useChartSize(box, svg, false, 1);
  const [dateFocused, setDateFocused] = useState(false);
  const geometry = useMemo(
    () =>
      trailGeometry(
        props.points.map((point) => ({
          time: toSpreadsheetSerial(point.date),
          value: point.change,
        })),
        props.target == null ? null : toSpreadsheetSerial(props.target),
        {
          left: INSET,
          right: width - INSET,
          top: INSET,
          bottom: HEIGHT - INSET,
        },
      ),
    [props.points, props.target, width],
  );
  const times = useMemo(() => props.points.map((_, index) => index), [props.points]);
  const scrub = usePlotScrub<number>({
    width,
    pick: (x) => (geometry === null ? null : nearestPoint(geometry.points, x)),
  });
  const { hovered, selected, setHovered, setSelected } = scrub;
  // A changed window must not keep a reading of a statement it no longer holds.
  useEffect(() => {
    setSelected((current) => (current !== null && current < props.points.length ? current : null));
    setHovered(null);
  }, [props.points, setSelected, setHovered]);
  useEffect(() => {
    if (props.resetSignal === undefined) return;
    setSelected(null);
    setHovered(null);
  }, [props.resetSignal, setSelected, setHovered]);
  const { onReading } = props;
  const isReading = hovered !== null || selected !== null;
  useEffect(() => {
    onReading?.(isReading);
  }, [isReading, onReading]);
  const opening = props.points[0];
  if (geometry === null || opening === undefined) return null;
  const last = geometry.points.length - 1;
  // The slider shows the pill on the latest statement while it has focus, as on the line charts.
  const active = hovered ?? selected ?? (dateFocused ? last : null);
  const shown = active === null ? undefined : geometry.points[active];
  const reading = active === null ? undefined : props.points[active];
  const closing = geometry.points[last];
  const spoken = (index: number): string => {
    const point = props.points[index];
    return point === undefined
      ? "No statement"
      : `${formatDateLong(point.date)}: ${amountText(point.change, hidden, true)} since ${formatDateLong(opening.date)}`;
  };
  const above = `${id}-above`;
  const below = `${id}-below`;

  return (
    <div
      class={`change-trail chart-axis-plot${shown === undefined ? "" : " reading"}`}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || (hovered === null && selected === null)) return;
        event.preventDefault();
        setHovered(null);
        setSelected(null);
      }}
    >
      <div ref={box} class="change-trail-plot">
        <svg ref={svg} viewBox={`0 0 ${String(width)} ${String(HEIGHT)}`} aria-hidden="true" {...scrub.handlers}>
          <defs>
            <clipPath id={above}>
              <rect x={0} y={-HEIGHT} width={width} height={HEIGHT + geometry.zeroY} />
            </clipPath>
            <clipPath id={below}>
              <rect x={0} y={geometry.zeroY} width={width} height={HEIGHT * 2} />
            </clipPath>
          </defs>
          <g class="plot-arrive" style={{ "--plot-arrival-origin": `${String(geometry.zeroY)}px` }}>
            <path class="trail-area gain" d={geometry.area} clip-path={`url(#${above})`} />
            <path class="trail-area loss" d={geometry.area} clip-path={`url(#${below})`} />
            <path class="trail-line gain" d={geometry.line} clip-path={`url(#${above})`} />
            <path class="trail-line loss" d={geometry.line} clip-path={`url(#${below})`} />
          </g>
          <line class="trail-zero" x1={INSET} x2={width - INSET} y1={geometry.zeroY} y2={geometry.zeroY} />
          {geometry.targetX !== null && (
            <line class="trail-target" x1={geometry.targetX} x2={geometry.targetX} y1={0} y2={HEIGHT} />
          )}
          <circle class="trail-end opening" cx={geometry.points[0]?.x ?? INSET} cy={geometry.zeroY} r={3} />
          {closing !== undefined && (
            <circle class={`trail-end closing ${toneClass(closing.value)}`} cx={closing.x} cy={closing.y} r={3.5} />
          )}
          {shown !== undefined && <ChartCrosshair id={id} x={shown.x} top={0} bottom={HEIGHT} />}
          {shown !== undefined && (
            <g class="chart-inspection-dots">
              <InspectionDot className={`trail-dot ${toneClass(shown.value)}`} highlighted point={shown} />
            </g>
          )}
        </svg>
      </div>
      {/* The window's ends sit on the trail's axis. A reading puts the shared date pill over them, carrying the change
       * so far as its second line: the values card would cover a plot this short. */}
      <div class="trail-axis" aria-hidden="true">
        <span class="trail-end-date">{formatDateShort(opening.date)}</span>
        <span class="trail-end-date">{formatDateShort(props.points[last]?.date ?? opening.date)}</span>
        {shown !== undefined && reading !== undefined && (
          <DatePill
            text={formatDateDigits(reading.date)}
            day={reading.date}
            detail={amountText(reading.change, hidden, true)}
            reserveDetail
            anchor={shown.x / width}
            row={0.5}
            order={active ?? 0}
          />
        )}
      </div>
      <ChartDateControl
        id={id}
        title={`${props.label} change`}
        input={dateControl}
        times={times}
        activeTime={active ?? last}
        valueText={spoken(active ?? last)}
        onFocus={() => {
          setHovered(null);
          setDateFocused(true);
        }}
        onBlur={() => {
          setDateFocused(false);
        }}
        onSelect={(index) => {
          setHovered(null);
          setSelected(index);
        }}
      />
      <span class="visually-hidden" id={`${id}-inspection-help`}>
        Arrow keys read each statement, from the one this change is measured from to the latest. Escape resets.
      </span>
    </div>
  );
}
