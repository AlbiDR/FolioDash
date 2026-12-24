import { scaleLinear, scaleUtc } from "d3-scale";
import { curveLinear, curveStepAfter, line } from "d3-shape";
import { monotoneSegments } from "./estimate/monotone";
import type { FundColor } from "../fund-color";

/** Domain-blind chart input: times are UTC milliseconds, values are plain numbers. */
export interface ChartPoint {
  readonly time: number;
  /** Null is a gap (no observation). Zero is a real value. */
  readonly value: number | null;
  /** A short note shown beside the value, for example how many observations share this time. */
  readonly detail?: string;
  /** Reporting role of a recorded statement, separate from value and provenance. */
  readonly role?: "close" | "statement" | "estimate";
  /** A known lifecycle boundary before this observation. */
  readonly breakBefore?: boolean;
}

export interface ChartSeries {
  readonly id: string;
  readonly label: string;
  /**
   * Draw dashed. For a series that is a different measure, never for the same measure from another source. A dashed
   * series is drawn in steps: it is net invested wherever it is used, which changes only when money is added.
   */
  readonly dashed?: boolean;
  /** The palette slot, so a companion series can share its fund's colour. Defaults to the series' position. */
  readonly slot?: number;
  /**
   * The fund's color, for a series that is one fund. A fund has the same color on every card, so it does not follow the
   * series' position (features/overview/model/fund-colors.ts). It wins over `slot`.
   */
  readonly fundColor?: FundColor | undefined;
  /**
   * A quiet companion line (dotted, faded) in the colour of its slot, drawn in steps like a dashed one (a fund's net
   * invested). It is left out of the legend and the readout.
   */
  readonly muted?: boolean;
  /** Observations to read, not a line to follow: drawn as separate markers, never joined, and left out of the inline legend. */
  readonly markers?: boolean;
  readonly points: readonly ChartPoint[];
}

export interface ChartLayout {
  readonly width: number;
  readonly height: number;
  readonly margin: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  /** Extend the value axis to include zero. Off for series where the baseline carries no meaning. */
  readonly includeZero: boolean;
  /**
   * Start the value axis at zero and keep every line on or above it: a value below zero is drawn on the baseline, and
   * its exact figure stays in the values card and the table. For charts of what was put in and what it is worth, where a
   * zero start is the honest baseline.
   */
  readonly zeroFloor?: boolean;
  /**
   * Draw plain value lines as the decided monotone curve (design-studies.md, Curve; portfolio-mobile-redesign.md,
   * Settled conflicts). Off where the chart offers the Recorded line, which joins its statements straight (owner,
   * 2026-12-06).
   */
  readonly rounded?: boolean;
}

export interface PlottedPoint {
  readonly seriesId: string;
  readonly time: number;
  readonly value: number;
  readonly detail: string | null;
  readonly role: "close" | "statement" | "estimate" | null;
  readonly x: number;
  readonly y: number;
}

export interface PlottedSeries {
  readonly id: string;
  readonly label: string;
  readonly dashed: boolean;
  readonly slot: number | null;
  readonly fundColor: FundColor | null;
  readonly muted: boolean;
  readonly markers: boolean;
  /** One path per unbroken run of two or more points. A gap always splits the line. */
  readonly paths: readonly string[];
  /** The filled shape under each run, down to the bottom of the plot. */
  readonly areas: readonly string[];
  readonly points: readonly PlottedPoint[];
}

export interface ChartGeometry {
  readonly empty: boolean;
  readonly plot: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
  readonly xTicks: readonly { readonly time: number; readonly x: number }[];
  readonly yTicks: readonly { readonly value: number; readonly y: number }[];
  readonly series: readonly PlottedSeries[];
  /** The axis bounds this geometry was drawn to, so a period change can morph from one set of axes to another. Null when empty. */
  readonly domain: { readonly time: readonly [number, number]; readonly value: readonly [number, number] } | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const TICK_TARGET = 5;
/** Use the zero value when it is on the displayed axis, otherwise the nearest plot edge. */
export function arrivalBaseline(geometry: ChartGeometry): number {
  const [low, high] = geometry.domain?.value ?? [0, 1];
  const zero = Math.min(1, Math.max(0, high / (high - low)));
  return geometry.plot.top + geometry.plot.height * zero;
}

/** Headroom above the highest and below the lowest value, as a share of the range: just enough that a stroke on the edge is not clipped. */
const VALUE_BUFFER = 0.01;

/** The finest step the floor and the ceiling are rounded to: about this many steps across the range. */
const FINE_TARGET = 12;

/**
 * The value axis for a range: its floor and ceiling, and the ticks between them. The floor and the ceiling are each
 * rounded outward to a fine step, so the axis stops just past the lowest and the highest value (for example -4.5k and
 * +4k) and leaves no empty buffer. The ticks between them are the round steps of a coarser grid, so the labels stay
 * readable; a coarse tick too close to either end is dropped, because the end is labelled itself. The scale is one
 * linear scale, so only the labels differ from side to side, never the height of a euro.
 */
export function roundedAxis(low: number, high: number): readonly [number, number, readonly number[]] {
  const exact = (value: number): number => Number(value.toPrecision(12));
  const stepOf = (target: number): number => {
    const found = scaleLinear().domain([low, high]).ticks(target);
    const first = found[0];
    const second = found[1];
    return first === undefined || second === undefined ? 0 : second - first;
  };
  const fine = stepOf(FINE_TARGET);
  const coarse = stepOf(TICK_TARGET);
  if (!(fine > 0) || !(coarse > 0)) {
    const scale = scaleLinear().domain([low, high]).nice(TICK_TARGET);
    const [start, end] = scale.domain() as [number, number];
    return [start, end, scale.ticks(TICK_TARGET)];
  }
  const floor = exact(Math.floor(low / fine + 1e-9) * fine);
  const ceiling = exact(Math.ceil(high / fine - 1e-9) * fine);
  const between = scaleLinear()
    .domain([floor, ceiling])
    .ticks(TICK_TARGET)
    .filter((tick) => tick - floor >= coarse * 0.6 - 1e-9 && ceiling - tick >= coarse * 0.6 - 1e-9);
  return [floor, ceiling, [floor, ...between, ceiling]];
}

const MONTH_MS = 30.44 * DAY_MS;

/** Every how many months the shared month scale labels: 12 past three years, 3 past eight months, otherwise 1. */
export function monthScaleStep(spanInMonths: number): 1 | 3 | 12 {
  return spanInMonths > 36 ? 12 : spanInMonths > 8 ? 3 : 1;
}

/**
 * One month scale for every line chart (portfolio-mobile-redesign.md, Rules shared by every card): the first of January,
 * April, July and October over a history of more than eight months, every January past three years, and every month
 * below that. Fewer than two such boundaries (a period of a month or so) leaves the scale's own ticks, whose month
 * names repeat and are dropped (axis-labels.ts). Which labels fit is decided where they are drawn, never here.
 */
function monthTicks(minTime: number, maxTime: number): Date[] | null {
  const every = monthScaleStep((maxTime - minTime) / MONTH_MS);
  const start = new Date(minTime);
  const ticks: Date[] = [];
  let month = Math.ceil((start.getUTCFullYear() * 12 + start.getUTCMonth()) / every) * every;
  for (;;) {
    const time = Date.UTC(Math.floor(month / 12), month % 12, 1);
    if (time > maxTime) break;
    if (time >= minTime) ticks.push(new Date(time));
    month += every;
  }
  return ticks.length >= 2 ? ticks : null;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Pure layout for a multi-series time line chart. The time axis is true elapsed
 * time, every series shares one set of axes so all plotted values inform the
 * bounds, and a missing observation breaks the line instead of being joined.
 */
export function computeLineChart(series: readonly ChartSeries[], layout: ChartLayout): ChartGeometry {
  const plot = {
    left: layout.margin.left,
    top: layout.margin.top,
    width: layout.width - layout.margin.left - layout.margin.right,
    height: layout.height - layout.margin.top - layout.margin.bottom,
  };
  // Scan bounds without spreading history into function arguments. Large histories
  // can exceed the engine's argument limit even when each series is small.
  let minTime = Infinity;
  let maxTime = -Infinity;
  let minValue = Infinity;
  let maxValue = -Infinity;
  let observed = false;
  for (const entry of series) {
    for (const point of entry.points) {
      if (point.value === null) continue;
      observed = true;
      minTime = Math.min(minTime, point.time);
      maxTime = Math.max(maxTime, point.time);
      minValue = Math.min(minValue, point.value);
      maxValue = Math.max(maxValue, point.value);
    }
  }
  if (!observed) return { empty: true, plot, xTicks: [], yTicks: [], series: [], domain: null };

  if (minTime === maxTime) {
    minTime -= DAY_MS;
    maxTime += DAY_MS;
  }
  if (layout.zeroFloor === true) {
    minValue = 0;
    maxValue = Math.max(maxValue, 0);
  } else if (layout.includeZero) {
    minValue = Math.min(minValue, 0);
    maxValue = Math.max(maxValue, 0);
  }
  if (minValue === maxValue) {
    const pad = Math.abs(minValue) > 0 ? Math.abs(minValue) * 0.1 : 1;
    minValue -= pad;
    maxValue += pad;
  }

  const xScale = scaleUtc()
    .domain([new Date(minTime), new Date(maxTime)])
    .range([plot.left, plot.left + plot.width]);
  // Round, evenly spaced steps (portfolio-mobile-redesign.md, Rules shared by every card): the axis spans a rounded range
  // around the data, a small buffer rounded outward to the next step, and labels only those steps, never the latest or
  // highest value, which the end dot and the figures above the chart carry. The buffer never crosses zero, so values
  // that are never negative never get a negative step, and a zero end stays at zero.
  const buffer = (maxValue - minValue) * VALUE_BUFFER;
  const [lowValue, highValue, yTickValues] = roundedAxis(
    minValue >= 0 ? Math.max(0, minValue - buffer) : minValue - buffer,
    maxValue <= 0 ? Math.min(0, maxValue + buffer) : maxValue + buffer,
  );
  const yScale = scaleLinear()
    .domain([lowValue, highValue])
    .range([plot.top + plot.height, plot.top]);
  // A chart that fills the days between statements keeps straight segments for what was recorded (the filled line,
  // which illustrates the days between, is the rounded one drawn by estimate/estimated-gap-layer.tsx). A chart
  // without the filled line draws its value lines as the same monotone curve, which passes through every statement and never goes beyond the two values it joins. Net invested
  // (dashed, or a quiet companion) changes only when money is added, so it holds its value until the next statement.
  const straight = line<PlottedPoint>()
    .x((point) => point.x)
    .y((point) => point.y)
    .curve(curveLinear)
    .digits(2);
  const stepped = line<PlottedPoint>()
    .x((point) => point.x)
    .y((point) => point.y)
    .curve(curveStepAfter)
    .digits(2);
  const rounded = (run: readonly PlottedPoint[]): string => {
    const at = (x: number, y: number): string => `${String(round(x))},${String(round(y))}`;
    const first = run[0] as PlottedPoint;
    return monotoneSegments(run).reduce(
      (path, { c1, c2, to }) => `${path}C${at(c1.x, c1.y)},${at(c2.x, c2.y)},${at(to.x, to.y)}`,
      `M${at(first.x, first.y)}`,
    );
  };
  const draw = (entry: ChartSeries, run: readonly PlottedPoint[]): string | null => {
    if (run.length < 2 || entry.markers === true) return null;
    if (entry.dashed === true || entry.muted === true) return stepped(run);
    // The curve needs strictly increasing x; two observations on one spot are joined straight instead.
    const increasing = run.every((point, index) => index === 0 || point.x > (run[index - 1] as PlottedPoint).x);
    return layout.rounded === true && increasing ? rounded(run) : straight(run);
  };

  const plotted = series.map((entry): PlottedSeries => {
    const ordered = entry.points.toSorted((left, right) => left.time - right.time);
    const points: PlottedPoint[] = [];
    const paths: string[] = [];
    const areas: string[] = [];
    const base = round(plot.top + plot.height);
    let run: PlottedPoint[] = [];
    const flush = (): void => {
      const drawn = draw(entry, run);
      const first = run[0];
      const last = run[run.length - 1];
      if (drawn !== null && first !== undefined && last !== undefined) {
        paths.push(drawn);
        areas.push(`${drawn}L${String(last.x)},${String(base)}L${String(first.x)},${String(base)}Z`);
      }
      run = [];
    };
    for (const point of ordered) {
      if (point.value === null) {
        flush();
        continue;
      }
      const placed: PlottedPoint = {
        seriesId: entry.id,
        time: point.time,
        value: point.value,
        detail: point.detail ?? null,
        role: point.role ?? null,
        x: round(xScale(new Date(point.time))),
        y: round(yScale(layout.zeroFloor === true ? Math.max(0, point.value) : point.value)),
      };
      points.push(placed);
      run.push(placed);
    }
    flush();
    return {
      id: entry.id,
      label: entry.label,
      dashed: entry.dashed === true,
      slot: entry.slot ?? null,
      fundColor: entry.fundColor ?? null,
      muted: entry.muted === true,
      markers: entry.markers === true,
      paths,
      areas,
      points,
    };
  });

  return {
    empty: false,
    plot,
    xTicks: (monthTicks(minTime, maxTime) ?? xScale.ticks(Math.max(2, Math.floor(plot.width / 110)))).map((date) => ({
      time: date.getTime(),
      x: round(xScale(date)),
    })),
    yTicks: yTickValues.map((value) => ({ value, y: round(yScale(value)) })),
    series: plotted,
    domain: {
      time: [minTime, maxTime],
      value: [lowValue, highValue],
    },
  };
}
