import type { JSX } from "preact";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { usePrivacy } from "../privacy/privacy";
import { ChartDateControl } from "./chart-date-control";
import { DatePill } from "./axis/date-pill";
import { ChartInspectionDetails } from "./inspection/inspection-details";
import { InspectionReadout } from "./inspection/inspection-readout";
import { InspectionTooltip } from "./inspection/inspection-tooltip";
import { type ObservationName, spokenName } from "./inspection/observation-name";
import { usePlotScrub } from "./inspection/use-plot-scrub";
import { TimeAxis } from "./axis/time-axis";
import { useAxisLabels } from "./axis/use-axis-labels";
import { visibleFormatter } from "../privacy/privacy-choice";
import { type BarSnapshot } from "./motion/bar-morph";
import { useBarMorph } from "./motion/use-bar-morph";
import { chartArrivalClass, chartArrivalOrder } from "./motion/recipe";
import { useChartSize } from "./sizing/use-chart-size";
import { toneOf } from "../tone";

export interface Bar {
  readonly key: string;
  readonly label: string;
  /** The exact date where the label does not carry it, for example `exported 1 Nov 2026`. Shown beside the label and read out with it. */
  readonly detail?: string | null;
  /** The observation this bar ends on, in the shape every chart's popups use: the exact day, then what it is. */
  readonly name?: ObservationName;
  /** Null is a month with no figure: no bar, never a zero bar. */
  readonly value: number | null;
}

/** The bar's observation name; one without a name is named by its label, with its detail as the kind. */
function nameOf(bar: Bar): ObservationName {
  return bar.name ?? { date: bar.label, kind: bar.detail ?? null };
}

/** The name as one phrase, for anything read aloud. */
function named(bar: Bar): string {
  return spokenName(nameOf(bar));
}

const WIDTH = 360;
const HEIGHT = 168;
const PAD = { top: 10, bottom: 24, side: 6 } as const;

/**
 * Bars above and below a zero line, gains in the gain colour and losses in the
 * loss colour. Heights are relative to the largest bar, so the shape shows the
 * pattern without stating an amount; values appear only in the table and the
 * inspection card, and not at all while amounts are hidden. They are read like
 * the line charts: hover, a touch that scrubs and stays, or the month slider.
 */
export function MonthlyBars(props: {
  readonly id: string;
  readonly title: string;
  /** The value's name in the inspection card, short enough for its narrow width. Defaults to the title. */
  readonly valueLabel?: string;
  readonly description: string;
  readonly bars: readonly Bar[];
  readonly formatValue: (value: number) => string;
  /** Identifies the period these bars belong to; a change moves the bars that stay from their old places. */
  readonly updateKey?: string;
  /** Grow the plot into height the card is given beside a taller neighbour, never below its own proportions. */
  readonly fillHeight?: boolean;
}): JSX.Element {
  const hidden = usePrivacy();
  const [dateFocused, setDateFocused] = useState(false);
  const dateControl = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLElement>(null);
  const plot = useRef<SVGSVGElement>(null);
  // The drawing scales with its width, so a filled height becomes a taller drawing in the same units.
  const { width, filledHeight } = useChartSize(container, plot, props.fillHeight === true, 200, 0);
  // Not rounded: a whole number of units is a box height that steps by a pixel or so between widths, which showed as the
  // plot trembling while the page changed width.
  const drawing = Math.max(HEIGHT, filledHeight === null ? HEIGHT : (filledHeight * WIDTH) / width);
  const band = (WIDTH - PAD.side * 2) / Math.max(1, props.bars.length);
  // The reading lands on the month whose band is under the pointer, even one with no figure.
  const scrub = usePlotScrub<string>({
    width: WIDTH,
    pick: (x) => {
      const index = Math.min(props.bars.length - 1, Math.max(0, Math.floor((x - PAD.side) / band)));
      return props.bars[index]?.key ?? null;
    },
  });
  const { hovered, selected: chosen, setHovered, setSelected } = scrub;
  useEffect(() => {
    setSelected((current) => (props.bars.some((bar) => bar.key === current) ? current : null));
    setHovered(null);
  }, [props.bars, setSelected, setHovered]);
  const present = props.bars.flatMap((bar) => (bar.value === null ? [] : [bar.value]));
  const top = Math.max(0, ...present);
  const bottom = Math.min(0, ...present);
  const span = top - bottom;
  const plotHeight = drawing - PAD.top - PAD.bottom;
  const zeroY = span === 0 ? PAD.top + plotHeight : PAD.top + (top / span) * plotHeight;
  const barWidth = Math.min(22, band * 0.62);
  const show = visibleFormatter(hidden, props.formatValue);
  const formatValue = props.formatValue;
  const formatCount = useCallback((value: number) => `${value > 0 ? "+" : ""}${formatValue(value)}`, [formatValue]);
  // The mask covers the digits only, so a hidden gain keeps its sign as before.
  const signed = visibleFormatter(hidden, formatCount);
  // The bars as the shared values table reads them: one series, a month per position.
  const tableTimes = useMemo(() => props.bars.map((_, index) => index), [props.bars]);
  const tableSeries = useMemo(
    () => [
      {
        id: "value",
        label: props.title,
        points: props.bars.map((bar, index) => ({
          time: index,
          value: bar.value,
        })),
      },
    ],
    [props.bars, props.title],
  );
  const axis = useAxisLabels(
    props.bars.map((bar, index) => ({
      key: bar.key,
      text: bar.label,
      x: PAD.side + band * (index + 0.5),
    })),
    PAD.side,
    WIDTH - PAD.side,
    present.length > 0,
  );

  // The bars as drawn now, so a change of period can move the months that stay and fade in the ones that appear.
  const snapshot: BarSnapshot = {
    keys: props.bars.map((bar) => bar.key),
    xs: props.bars.map((_, index) => PAD.side + band * index + (band - barWidth) / 2),
    frame: span === 0 ? null : { zeroY, scale: plotHeight / span },
  };
  useBarMorph(plot, snapshot, props.updateKey);

  if (present.length === 0) {
    return <p class="empty-note">No month has a figure to show yet.</p>;
  }
  const latest = props.bars.findLast((bar) => bar.value !== null);
  const selected = props.bars.find((bar) => bar.key === chosen);
  const shown = props.bars.find((bar) => bar.key === hovered) ?? selected ?? latest;
  const shownIndex = props.bars.findIndex((bar) => bar.key === shown?.key);
  // The values card follows a bar being read, as on the Performance chart; the pill alone stays while the slider has focus.
  const reading = hovered !== null || selected !== undefined;
  const inspected = reading || dateFocused;
  const pill =
    shown !== undefined && shownIndex >= 0 && inspected
      ? { x: PAD.side + band * (shownIndex + 0.5), text: shown.label }
      : null;
  function resetInspection(): void {
    setHovered(null);
    setSelected(null);
    if (dateControl.current?.disabled === false) dateControl.current.focus({ preventScroll: true });
    else container.current?.focus({ preventScroll: true });
  }
  return (
    <figure
      ref={container}
      class="bars"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !reading) return;
        event.preventDefault();
        resetInspection();
      }}
    >
      {/* The readout keeps the latest month; the card beside a bar being read says what, the date pill says when. */}
      <InspectionReadout
        date={latest === undefined ? "" : nameOf(latest).date}
        day={latest === undefined ? undefined : nameOf(latest).day}
        secondary={latest === undefined ? "\u00a0" : (nameOf(latest).kind ?? "\u00a0")}
        items={[
          {
            key: "value",
            label: props.title,
            value: latest?.value ?? null,
            text: latest?.value == null ? "-" : signed(latest.value),
            format: formatCount,
            tone: toneOf(latest?.value),
          },
        ]}
        hidden={hidden}
        formatValue={formatCount}
      />
      <div class="chart-axis-plot">
        <svg
          ref={plot}
          class="bars-svg"
          viewBox={`0 0 ${String(WIDTH)} ${String(drawing)}`}
          role="img"
          aria-label={props.description}
          {...scrub.handlers}
        >
          <line class="bars-zero" x1={PAD.side} x2={WIDTH - PAD.side} y1={zeroY} y2={zeroY} />
          {props.bars.map((bar, index) => {
            const x = PAD.side + band * index + (band - barWidth) / 2;
            const value = bar.value;
            const height = value === null || span === 0 ? 0 : (Math.abs(value) / span) * plotHeight;
            const y = value === null ? zeroY : value >= 0 ? zeroY - height : zeroY;
            return (
              <g key={bar.key} class={`bars-item${bar.key === shown?.key ? " is-active" : ""}`}>
                {value !== null && (
                  <rect
                    class={`bar ${toneOf(value) ?? ""} ${chartArrivalClass("bar")}`}
                    style={{
                      "--plot-arrival-origin": `${String(zeroY)}px`,
                      ...chartArrivalOrder(index),
                    }}
                    x={x}
                    y={y}
                    width={barWidth}
                    height={Math.max(height, 1.5)}
                    rx={Math.min(6, barWidth / 3)}
                  />
                )}
              </g>
            );
          })}
          <TimeAxis group={axis.group} labels={axis.labels} y={drawing - 6} pill={pill} />
        </svg>
        {pill !== null && shown !== undefined && (
          <DatePill
            text={nameOf(shown).date}
            day={nameOf(shown).day}
            detail={nameOf(shown).kind}
            reserveDetail
            anchor={pill.x / WIDTH}
            row={(drawing - 12) / drawing}
            order={shownIndex}
          />
        )}
        {reading && pill !== null && shown !== undefined && (
          <InspectionTooltip
            anchor={pill.x / WIDTH}
            rows={[
              {
                key: "value",
                label: props.valueLabel ?? props.title,
                value: shown.value === null ? "Unavailable" : signed(shown.value),
              },
            ]}
          />
        )}
        <ChartDateControl
          id={props.id}
          title={props.title}
          step="month"
          input={dateControl}
          times={props.bars.map((_, index) => index)}
          activeTime={shownIndex >= 0 ? shownIndex : undefined}
          valueText={
            shown === undefined
              ? "No observation"
              : `${named(shown)}: ${shown.value === null ? "Unavailable" : show(shown.value)}`
          }
          onFocus={() => {
            setHovered(null);
            setDateFocused(true);
          }}
          onBlur={() => {
            setDateFocused(false);
          }}
          onSelect={(index) => {
            setHovered(null);
            setSelected(index === null ? null : (props.bars[index]?.key ?? null));
          }}
        />
      </div>
      <ChartInspectionDetails
        id={props.id}
        title={props.title}
        step="month"
        resetDisabled={!reading}
        onReset={resetInspection}
        series={tableSeries}
        times={tableTimes}
        nameObservation={(index) => {
          const bar = props.bars[index];
          return bar === undefined ? { date: "", kind: null } : nameOf(bar);
        }}
        show={show}
      />
    </figure>
  );
}
