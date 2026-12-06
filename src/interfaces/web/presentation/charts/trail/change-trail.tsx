import type { JSX } from "preact";
import { useId, useMemo, useRef, useState } from "preact/hooks";
import {
  type IsoDate,
  formatDateLong,
  formatDateShort,
  toSpreadsheetSerial,
} from "../../../../../core/values/iso-date";
import type { EuroCents } from "../../../../../core/values/money";
import { Amount, usePrivacy } from "../../privacy/privacy";
import { amountText } from "../../privacy/privacy-choice";
import { nearestPoint, trailGeometry } from "./trail-geometry";
import "./change-trail.css";

/**
 * How one change built up, statement by statement: it starts on the zero line at the statement it is measured from
 * and ends exactly on the figure beside it. Above zero is gain and below is loss, whatever the figure's own sign, so a
 * change that dipped before recovering shows the dip. A pointer or the arrow keys read any recorded statement; the
 * line between statements is a straight join and is never offered as a reading.
 */
export function ChangeTrail(props: {
  /** Names the change for assistive technology, such as "Year to date". */
  readonly label: string;
  readonly points: readonly { readonly date: IsoDate; readonly change: EuroCents }[];
  /** The date the comparison aimed for when the nearest statement is a few days away from it. */
  readonly target?: IsoDate | null | undefined;
}): JSX.Element | null {
  const id = useId();
  const hidden = usePrivacy();
  const plot = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const focused = useRef(false);
  const geometry = useMemo(
    () =>
      trailGeometry(
        props.points.map((point) => ({ time: toSpreadsheetSerial(point.date), value: point.change })),
        props.target == null ? null : toSpreadsheetSerial(props.target),
      ),
    [props.points, props.target],
  );
  const opening = props.points[0];
  if (geometry === null || opening === undefined) return null;
  const last = geometry.points.length - 1;
  const shown = active === null ? null : geometry.points[active];
  const reading = active === null ? undefined : props.points[active];
  const spoken = (index: number): string => {
    const point = props.points[index];
    return point === undefined
      ? ""
      : `${formatDateLong(point.date)}: ${amountText(point.change, hidden, true)} since ${formatDateLong(opening.date)}`;
  };
  const read = (event: PointerEvent): void => {
    const box = plot.current?.getBoundingClientRect();
    if (box === undefined || box.width === 0) return;
    setActive(nearestPoint(geometry.points, ((event.clientX - box.left) / box.width) * 100));
  };
  const above = `${id}-above`;
  const below = `${id}-below`;
  const end = geometry.points[last];

  return (
    <div class={`change-trail${shown === null ? "" : " reading"}`}>
      <div ref={plot} class="change-trail-plot">
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          onPointerMove={read}
          onPointerDown={read}
          onPointerLeave={() => {
            // A keyboard reading stays where the keys left it.
            if (!focused.current) setActive(null);
          }}
        >
          <defs>
            <clipPath id={above}>
              <rect x="-1" y="-1" width="102" height={geometry.zeroY + 1} />
            </clipPath>
            <clipPath id={below}>
              <rect x="-1" y={geometry.zeroY} width="102" height={101 - geometry.zeroY} />
            </clipPath>
          </defs>
          <g class="plot-arrive" style={{ "--plot-arrival-origin": `${String(geometry.zeroY)}px` }}>
            <path class="trail-area gain" d={geometry.area} clip-path={`url(#${above})`} />
            <path class="trail-area loss" d={geometry.area} clip-path={`url(#${below})`} />
            <path class="trail-line gain" d={geometry.line} clip-path={`url(#${above})`} />
            <path class="trail-line loss" d={geometry.line} clip-path={`url(#${below})`} />
          </g>
          <line class="trail-zero" x1="0" x2="100" y1={geometry.zeroY} y2={geometry.zeroY} />
          {geometry.targetX !== null && (
            <line class="trail-target" x1={geometry.targetX} x2={geometry.targetX} y1="0" y2="100" />
          )}
        </svg>
        {/* Marks move by a share of the plot; this layer clips their full-size boxes just outside it. */}
        <div class="trail-marks" aria-hidden="true">
          <div class="trail-track">
            <span class="trail-mark opening" style={markAt(geometry.points[0]?.x ?? 0, geometry.zeroY)} />
            {end !== undefined && <span class={`trail-mark closing ${tone(end.value)}`} style={markAt(end.x, end.y)} />}
            <span class="trail-cursor" style={{ "--trail-x": `${String(shown?.x ?? end?.x ?? 0)}%` }} />
            <span
              class={`trail-mark reading-mark ${tone(shown?.value ?? end?.value ?? 0)}`}
              style={markAt(shown?.x ?? end?.x ?? 0, shown?.y ?? end?.y ?? 0)}
            />
          </div>
        </div>
      </div>
      {/* At rest the readout names the window's ends; a reading crossfades in over them. */}
      <p class="trail-readout" aria-hidden="true">
        <span class="trail-ends">
          <span>{formatDateShort(opening.date)}</span>
          <span>{formatDateShort(props.points[last]?.date ?? opening.date)}</span>
        </span>
        <span class="trail-reading">
          {reading !== undefined && (
            <>
              <span>{formatDateShort(reading.date)}</span>
              <span class={tone(reading.change)}>
                <Amount cents={reading.change} signed />
              </span>
            </>
          )}
        </span>
      </p>
      <input
        class="trail-scrub"
        type="range"
        min={0}
        max={last}
        step={1}
        value={active ?? last}
        aria-label={`${props.label}, by statement`}
        aria-valuetext={spoken(active ?? last)}
        onFocus={() => {
          focused.current = true;
          setActive((current) => current ?? last);
        }}
        onBlur={() => {
          focused.current = false;
          setActive(null);
        }}
        onInput={(event) => {
          setActive(Number(event.currentTarget.value));
        }}
      />
    </div>
  );
}

const tone = (value: number): string => (value > 0 ? "gain" : value < 0 ? "loss" : "");

/** Places a mark by its share of the plot, through a transform only. */
const markAt = (x: number, y: number): Record<string, string> => ({
  "--trail-x": `${String(x)}%`,
  "--trail-y": `${String(y)}%`,
});
