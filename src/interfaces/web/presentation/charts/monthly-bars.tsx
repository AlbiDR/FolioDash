import type { JSX } from "preact";
import { ticks as roundTicks } from "d3-array";
import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import { usePrivacy } from "../privacy/privacy";
import { ChartDateControl } from "./chart-date-control";
import { DatePill } from "./axis/date-pill";
import { EmptyNote } from "../../shared/ui/empty-note";
import { fullWords, type StagedWords } from "../../shared/ui/words/length-stages";
import { ResetView } from "../../shared/controls/actions/reset-view";
import { ChartInspectionDetails } from "./inspection/inspection-details";
import { InspectionReadout } from "./inspection/inspection-readout";
import { InspectionTooltip } from "./inspection/inspection-tooltip";
import { ReadingFade } from "./inspection/reading-fade";
import { NOT_KNOWN, type ObservationName, spokenName } from "./inspection/observation-name";
import { useLabelsAside } from "./inspection/use-labels-aside";
import { usePlotScrub } from "./inspection/use-plot-scrub";
import { TimeAxis } from "./axis/time-axis";
import { monthScaleStep } from "./line-chart-geometry";
import { useAxisLabels } from "./axis/use-axis-labels";
import { visibleFormatter } from "../privacy/privacy-choice";
import { MovingCanvas, PlotClip } from "./line-chart-parts";
import type { ChartView } from "./motion/chart-view";
import { useViewMotion } from "./motion/use-view-motion";
import { useFirstArrival } from "./motion/use-first-arrival";
import { chartArrivalClass, chartArrivalOrder } from "./motion/recipe";
import { type BarScene, barPath, dividerAt, firstPlace } from "./plot/bar-drawing";
import { barDrawing } from "./plot/bar-scene-drawing";
import { useChartSize } from "./sizing/use-chart-size";
import { AxisVeil } from "./axis/axis-veil";
import { ValueLabel } from "./axis/value-label";
import { useValueAxis } from "./use-value-axis";
import { DOUBLE_PRESS_MS } from "../../shared/controls/actions/stray-press";
import { toneOf } from "../tone";
import { pastBorder } from "../../shared/motion/page/past-border";
import { READING_MARGIN } from "./line-chart-layout";

export interface Bar {
  readonly key: string;
  readonly label: string;
  /** The exact date where the label does not carry it, for example `exported 1 Nov 2026`. Shown beside the label and read out with it. */
  readonly detail?: string | null;
  /** The observation this bar ends on, in the shape every chart's popups use: the exact day, then what it is. */
  readonly name?: ObservationName;
  /** Null is a month with no figure: no bar, never a zero bar. */
  readonly value: number | null;
  /** The reporting month as a month serial (year times 12 plus the month, from 0), which the shared month scale reads. */
  readonly month?: number;
}

/** The bar's observation name; one without a name is named by its label, with its detail as the kind. */
function nameOf(bar: Bar): ObservationName {
  return bar.name ?? { date: bar.label, kind: bar.detail ?? null };
}

/** The name as one phrase, for anything read aloud. */
function named(bar: Bar): string {
  return spokenName(nameOf(bar));
}

/** The drawing's own height for its width, in the page's pixels; a card with height to spare gives it more. */
const RATIO = 168 / 360;
// The first bar stands on the plot's left edge; the right margin, as wide as its labels, holds the value axis.
const PAD = { top: 10, bottom: 24, left: 0 } as const;
/** Between the plot and the longest value label. */
const LABEL_GAP = 5;
/** Between two month labels. Closer than on a line chart, so a phone names the months it named when they were smaller. */
const MONTH_GAP = 8;
/** The clear space the unfinished month stands apart by, with its divider in the middle. */
const PENDING_GAP = 10;

/**
 * Bars above and below a zero line, gains in the gain colour and losses in the
 * loss colour. Heights are relative to the largest bar, so the shape shows the
 * pattern without stating an amount; values appear only in the table and the
 * inspection card, and not at all while amounts are hidden. They are read like
 * the line charts: hover, a touch that scrubs and stays, or the month slider.
 *
 * @catalogue Charts
 * @instead bars drawn by hand
 */
export function MonthlyBars(props: {
  readonly id: string;
  readonly title: StagedWords;
  /** The value's name in the inspection card, short enough for its narrow width. Defaults to the title. */
  readonly valueLabel?: string;
  readonly description: string;
  readonly bars: readonly Bar[];
  readonly formatValue: (value: number) => string;
  /** Identifies the period these bars belong to; a change moves the bars that stay from their old places. */
  readonly updateKey?: string;
  /** Grow the plot into height the card is given beside a taller neighbour, never below its own proportions. */
  readonly fillHeight?: boolean;
  /** Drawn in place of the readout above the bars, for example the card's own header figures. */
  readonly figures?: JSX.Element;
  /** What the figures belong to. When it changes, a filling plot takes or gives up the room of their rows as they move. */
  readonly figuresKey?: string;
  /** The bar chosen when the chart is first drawn, such as one kept from the last visit. */
  readonly chosen?: string | null;
  /** Told the bar chosen by a tap or the slider (null for the latest month); a bar that leaves the range is dropped. */
  readonly onChoose?: (key: string | null) => void;
  /** The month still in progress: set apart by a dashed divider and a small gap, and given no axis label. */
  readonly pendingKey?: string | null;
  /** Text at the head of the chart tools, under their buttons. */
  readonly note?: string;
  /** The signed short label of a value on the axis, for example `+2k`. */
  readonly formatAxisValue?: (value: number) => string;
}): JSX.Element {
  const title = fullWords(props.title);
  const hidden = usePrivacy();
  const [dateFocused, setDateFocused] = useState(false);
  const dateControl = useRef<HTMLInputElement>(null);
  const container = useRef<HTMLElement>(null);
  const plot = useRef<SVGSVGElement>(null);
  const layer = useRef<SVGGElement>(null);
  const arriving = useFirstArrival(props.updateKey);
  // Drawn in the page's own pixels, as the line charts are, so its words and hairlines keep one size at every width.
  const { width, filledHeight } = useChartSize(
    container,
    plot,
    props.fillHeight === true,
    200,
    0,
    undefined,
    props.figuresKey,
  );
  // Not rounded: a whole number of units is a box height that steps by a pixel or so between widths, which showed as the
  // plot trembling while the page changed width.
  const natural = width * RATIO;
  const drawing = Math.max(natural, filledHeight ?? natural);
  const present = props.bars.flatMap((bar) => (bar.value === null ? [] : [bar.value]));
  // The floor and the ceiling are each rounded outward to a fine step of their own, so the axis stops just past the
  // lowest and the highest bar (for example -4.5k and +4k) and the plot is not left with empty buffer. One scale
  // serves both sides, so a euro is the same height above and below the zero line; only the labels differ.
  const low = Math.min(0, ...present);
  const high = Math.max(0, ...present);
  const found = roundTicks(low, high, 12);
  const fine = found.length >= 2 ? (found[1] ?? 0) - (found[0] ?? 0) : 0;
  const exact = (value: number): number => Number(value.toPrecision(12));
  const bottom = fine > 0 ? exact(Math.floor(low / fine + 1e-9) * fine) : low;
  const top = fine > 0 ? exact(Math.ceil(high / fine - 1e-9) * fine) : high;
  const ticks = [...new Set([bottom, 0, top])];
  const span = top - bottom;
  const formatTick = props.formatAxisValue ?? String;
  const labelOf = (tick: number): string => (tick === 0 ? "0" : formatTick(tick));
  const labels = ticks.map(labelOf);
  const labelWords = labels.join(" ");
  const valueAxis = useValueAxis(
    useMemo(() => ({ labelWords }), [labelWords]),
    LABEL_GAP,
  );
  valueAxis.labels.current = labels;
  const plotRight = width - valueAxis.margin;
  const pendingIndex = props.bars.findIndex((bar) => bar.key === props.pendingKey);
  const gap = pendingIndex < 0 ? 0 : PENDING_GAP;
  const band = (plotRight - PAD.left - gap) / Math.max(1, props.bars.length);
  // A bar's left edge before centring: the unfinished month is moved over by the extra gap.
  const bandLeft = (index: number): number =>
    PAD.left + band * index + (pendingIndex >= 0 && index >= pendingIndex ? gap : 0);
  // The reading lands on the month whose band is under the pointer, even one with no figure.
  const indexAt = (x: number): number => {
    const shifted = pendingIndex >= 0 && x >= bandLeft(pendingIndex) ? x - gap : x;
    return Math.min(props.bars.length - 1, Math.max(0, Math.floor((shifted - PAD.left) / band)));
  };
  const barAt = (x: number, held: string | null): Bar | undefined =>
    pastBorder(
      props.bars.find((bar) => bar.key === held),
      Math.min(READING_MARGIN, band / 4),
      (away) => props.bars[indexAt(x + away)],
    );
  const scrub = usePlotScrub<string>({
    width,
    pick: (x, _time, _y, held) => barAt(x, held)?.key ?? null,
    initial: props.chosen ?? null,
  });
  const { hovered, selected: chosen, setHovered, setSelected } = scrub;
  const pressed = useRef<{ readonly key: string | null; readonly at: number }>({ key: null, at: 0 });
  useLabelsAside(plot, hovered !== null || chosen !== null || dateFocused);
  useEffect(() => {
    setSelected((current) => (props.bars.some((bar) => bar.key === current) ? current : null));
    setHovered(null);
  }, [props.bars, setSelected, setHovered]);
  const { onChoose } = props;
  useEffect(() => {
    onChoose?.(chosen);
  }, [chosen, onChoose]);
  const plotHeight = drawing - PAD.top - PAD.bottom;
  const zeroY = span === 0 ? PAD.top + plotHeight : PAD.top + (top / span) * plotHeight;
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
        label: title,
        points: props.bars.map((bar, index) => ({
          time: index,
          value: bar.value,
        })),
      },
    ],
    [props.bars, title],
  );
  // The same month scale as the line charts: January, April, July and October over a long history, every January past
  // three years. A history too short to name two of them labels every month. The month in progress has no label.
  const months = props.bars.flatMap((bar) => (bar.month === undefined ? [] : [bar.month]));
  const step = monthScaleStep(months.length === 0 ? 0 : Math.max(...months) - Math.min(...months));
  const scaled = props.bars.filter((bar) => bar.month !== undefined && bar.month % step === 0).length >= 2;
  const axis = useAxisLabels(
    props.bars.flatMap((bar, index) =>
      index === pendingIndex || (scaled && (bar.month === undefined || bar.month % step !== 0))
        ? []
        : [{ key: bar.key, text: bar.label, x: bandLeft(index) + band / 2 }],
    ),
    PAD.left,
    plotRight,
    present.length > 0,
    MONTH_GAP,
  );

  const latest = props.bars.findLast((bar) => bar.value !== null);
  const selected = props.bars.find((bar) => bar.key === chosen);
  const shown = props.bars.find((bar) => bar.key === hovered) ?? selected ?? latest;

  // The drawing as it is now, so a change of period can carry it over to the next one.
  const places = useRef<{ readonly of: ReadonlyMap<string, number>; readonly history: number }>({
    of: new Map(),
    history: 0,
  });
  const keys = props.bars.map((bar) => bar.key);
  const joined = firstPlace(places.current.of, keys);
  const first = joined ?? 0;
  places.current = {
    of: new Map(keys.map((key, index) => [key, first + index])),
    history: places.current.history + (joined === null ? 1 : 0),
  };
  const scene: BarScene = {
    months: props.bars.map((bar, index) => ({
      key: bar.key,
      place: first + index,
      value: bar.value,
      state: `bars-item${bar.key === shown?.key ? " is-active" : ""}${bar.key === (selected ?? latest)?.key ? " is-selected" : ""}`,
      tone: `bar ${toneOf(bar.value) ?? ""}`,
    })),
    pending: pendingIndex < 0 ? null : first + pendingIndex,
    gap,
    history: places.current.history,
  };
  const slots = Math.max(1, props.bars.length);
  const area = { left: PAD.left, top: PAD.top, width: band * slots, height: plotHeight };
  // Months that all stand at zero have no scale of their own; theirs puts the zero line at the foot, as for gains alone.
  const view: ChartView = { time: [first, first + slots], value: span === 0 ? [0, 1] : [bottom, top], plot: area };
  useViewMotion({
    layer,
    frame: layer,
    clip: `${props.id}-plot-clip`,
    scene: present.length === 0 ? null : scene,
    view: span === 0 || plotHeight <= 0 || band <= 0 ? null : view,
    drawing: barDrawing,
    updateKey: props.updateKey,
    ready: valueAxis.ready,
    axes: { value: valueAxis.group, time: axis.group },
    hidden,
  });

  if (present.length === 0) {
    return <EmptyNote>No month has a figure to show yet.</EmptyNote>;
  }
  const shownIndex = props.bars.findIndex((bar) => bar.key === shown?.key);
  // The values card follows a bar being read, as on the Performance chart; the pill alone stays while the slider has focus.
  const reading = hovered !== null || selected !== undefined;
  const inspected = reading || dateFocused;
  const pill = shown !== undefined && shownIndex >= 0 && inspected ? { x: bandLeft(shownIndex) + band / 2 } : null;
  // What a reading was drawn from: when any of it changes, one that is fading out is dropped at once.
  const readFrom = [props.bars, hidden, width];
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
      <ResetView
        class="chart-reset-view"
        active={selected !== undefined}
        label="Reset chart inspection"
        onReset={resetInspection}
      />
      {props.figures ?? (
        <>
          {/* The readout keeps the latest month; the card beside a bar being read says what, the date pill says when. */}
          <InspectionReadout
            date={latest === undefined ? "" : nameOf(latest).date}
            day={latest === undefined ? undefined : nameOf(latest).day}
            secondary={latest === undefined ? "\u00a0" : (nameOf(latest).kind ?? "\u00a0")}
            items={[
              {
                key: "value",
                label: title,
                value: latest?.value ?? null,
                text: latest?.value == null ? "-" : signed(latest.value),
                format: formatCount,
                tone: toneOf(latest?.value),
              },
            ]}
            hidden={hidden}
            formatValue={formatCount}
          />
        </>
      )}
      <div class="chart-axis-plot">
        <svg
          ref={plot}
          class="bars-svg"
          data-natural-plot={String(natural)}
          data-natural-ratio={String(RATIO)}
          viewBox={`0 0 ${String(width)} ${String(drawing)}`}
          data-chosen={selected === undefined ? undefined : ""}
          role="img"
          aria-label={props.description}
          {...scrub.handlers}
          onClick={(event) => {
            // A tap or click on a month chooses it; on the chosen month again, it lets go and the latest shows.
            const box = event.currentTarget.getBoundingClientRect();
            if (box.width === 0) return;
            // The month that is read is the one a press chooses.
            const bar = barAt(((event.clientX - box.left) * width) / box.width, hovered);
            // A month with no bar (no statement before it) has nothing to show, so a click on its slot chooses nothing.
            const key = bar === undefined || bar.value === null ? null : bar.key;
            // The second half of a double press on a month does not take the choice back (UXC-15).
            const { key: before, at } = pressed.current;
            if (key !== null && key === before && event.timeStamp - at < DOUBLE_PRESS_MS) return;
            pressed.current = { key, at: event.timeStamp };
            setSelected((current) => (key === null || key === current ? null : key));
          }}
        >
          <PlotClip id={`${props.id}-plot-clip`} plot={area} />
          <g ref={valueAxis.group}>
            {ticks.map((tick, index) => {
              const y = zeroY - (tick / (span === 0 ? 1 : span)) * plotHeight;
              return (
                <g key={tick} data-tick={tick} data-y={y}>
                  <line
                    class={tick === 0 ? "bars-zero chart-rule chart-baseline" : "chart-rule"}
                    x1={0}
                    x2={plotRight}
                    y1={y}
                    y2={y}
                  />
                  <ValueLabel x={width} y={y} text={labels[index] ?? ""} hidden={hidden} middle="line" />
                </g>
              );
            })}
          </g>
          {pendingIndex >= 0 && (
            <line
              class="bars-divider"
              data-moves
              x1={dividerAt(view, scene)}
              x2={dividerAt(view, scene)}
              y1={PAD.top}
              y2={drawing - PAD.bottom}
            />
          )}
          <g ref={layer}>
            <g class="bars-leaving" />
            <g class="bars-now">
              {scene.months.map((month, index) => (
                <g key={month.key} class={month.state}>
                  {month.value !== null && (
                    <path
                      class={`${month.tone} ${arriving ? chartArrivalClass("bar") : ""}`}
                      style={{
                        "--plot-arrival-origin": `${String(zeroY)}px`,
                        ...chartArrivalOrder(index),
                      }}
                      d={barPath(view, scene, month)}
                    />
                  )}
                </g>
              ))}
            </g>
          </g>
          <TimeAxis group={axis.group} labels={axis.labels} y={drawing - 6} />
        </svg>
        <MovingCanvas />
        <AxisVeil axis={valueAxis.group} hidden={hidden} label={labelOf} />
        <ReadingFade as="div" show={pill !== null} from={readFrom}>
          {pill !== null && shown !== undefined && (
            <DatePill
              text={nameOf(shown).date}
              day={nameOf(shown).day}
              detail={nameOf(shown).kind}
              reserveDetail
              anchor={pill.x / width}
              order={shownIndex}
            />
          )}
        </ReadingFade>
        <ReadingFade as="div" show={reading && pill !== null} from={readFrom}>
          {reading && pill !== null && shown !== undefined && (
            <InspectionTooltip
              anchor={pill.x / width}
              rows={[
                {
                  key: "value",
                  label: props.valueLabel ?? title,
                  value: shown.value === null ? NOT_KNOWN : signed(shown.value),
                },
              ]}
            />
          )}
        </ReadingFade>
        <ChartDateControl
          id={props.id}
          title={title}
          step="month"
          input={dateControl}
          times={props.bars.map((_, index) => index)}
          activeTime={shownIndex >= 0 ? shownIndex : undefined}
          valueText={
            shown === undefined
              ? "No observation"
              : `${named(shown)}: ${shown.value === null ? NOT_KNOWN : show(shown.value)}`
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
        {...(props.note === undefined ? {} : { note: props.note })}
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
