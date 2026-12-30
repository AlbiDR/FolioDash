import { DAY_MILLISECONDS } from "../../../../../core/values/iso-date";
import { QUIET_STRENGTH } from "../estimate/line-strength";
import { monotoneSegments } from "../estimate/monotone";
import type { ChartView } from "../motion/geometry-morph";
import type { LinePiece, LineShape } from "../motion/line-shape";
import type { DailyCurve } from "./daily-curve";

/** Where a day and a value stand in a view. */
export interface Placed {
  readonly x: (time: number) => number;
  readonly y: (value: number) => number;
}

export function placedIn(view: ChartView): Placed {
  const { plot } = view;
  const across = plot.width / (view.time[1] - view.time[0]);
  const up = plot.height / (view.value[1] - view.value[0]);
  return {
    x: (time) => plot.left + (time - view.time[0]) * across,
    y: (value) => plot.top + plot.height - (value - view.value[0]) * up,
  };
}

/** The value line as a view shows it. */
export interface CurveDrawing {
  /** The whole line, each unbroken part of it a move of its own. */
  readonly line: string;
  /** The same parts closed down to the foot of the plot. */
  readonly areas: readonly string[];
  readonly shape: LineShape;
}

/** Days closer together than this many units are drawn by the lowest and the highest of each unit or so. */
const CURVE_FROM = 2.5;
/** How wide a stretch its lowest and its highest value stand for. */
const COLUMN = 1.2;

/** How near the edge of the plot is on it, in units. */
const EDGE = 1e-3;

const xy = (x: number, y: number): string => `${x.toFixed(2)},${y.toFixed(2)}`;

interface Place {
  readonly x: number;
  readonly y: number;
}

/** A cubic whose control points sit at thirds of its width, so a height is all each of its four points needs. */
interface Piece {
  readonly from: Place;
  readonly to: Place;
  readonly c1: number;
  readonly c2: number;
}

const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

/** The part of a piece between two shares of its width: again exactly such a cubic. */
function part({ from, to, c1, c2 }: Piece, start: number, end: number): Piece {
  const heights = [from.y, c1, c2, to.y] as const;
  /** The height the four points give when each step mixes them by its own share. */
  const blend = (first: number, second: number, third: number): number => {
    const [a, b, c] = [0, 1, 2].map((at) => mix(heights[at] as number, heights[at + 1] as number, first));
    return mix(mix(a as number, b as number, second), mix(b as number, c as number, second), third);
  };
  return {
    from: { x: mix(from.x, to.x, start), y: blend(start, start, start) },
    c1: blend(start, start, end),
    c2: blend(start, end, end),
    to: { x: mix(from.x, to.x, end), y: blend(end, end, end) },
  };
}

/**
 * Collects a line piece by piece: what is drawn, what lies under it, and its shape for the shading. It is drawn from one
 * side of the plot to the other and no further, so on every frame it begins at the edge with the soft side it has at
 * rest, instead of being cut there.
 */
function pen(plot: ChartView["plot"], shaded: boolean) {
  const [left, right, foot] = [plot.left, plot.left + plot.width, plot.top + plot.height];
  const lines: string[] = [];
  const areas: string[] = [];
  const shape: LinePiece[] = [];
  let path = "";
  let begun = 0;
  let end = 0;
  let at: Place | null = null;
  const lift = (): void => {
    if (end > begun && path !== "") {
      lines.push(path);
      if (shaded) areas.push(`${path}L${xy(end, foot)}L${xy(begun, foot)}Z`);
    }
    path = "";
    at = null;
  };
  const draw = (whole: Piece, curved: boolean): void => {
    const width = whole.to.x - whole.from.x;
    if (whole.to.x < left - EDGE || whole.from.x > right + EDGE) return;
    const [start, stop] = [(left - whole.from.x) / width, (right - whole.from.x) / width];
    const cut = width > 0 && (whole.from.x < left - EDGE || whole.to.x > right + EDGE);
    const { from, to, c1, c2 } = cut ? part(whole, Math.max(0, start), Math.min(1, stop)) : whole;
    if (path === "") {
      path = `M${xy(from.x, from.y)}`;
      begun = from.x;
    }
    const third = (to.x - from.x) / 3;
    path += curved ? `C${xy(from.x + third, c1)} ${xy(to.x - third, c2)} ${xy(to.x, to.y)}` : `L${xy(to.x, to.y)}`;
    end = to.x;
    if (shaded && to.x > from.x) shape.push({ start: from.x, end: to.x, y: [from.y, c1, c2, to.y] });
  };
  const to = (x: number, y: number): void => {
    const next = { x, y };
    if (at !== null) draw({ from: at, to: next, c1: mix(at.y, y, 1 / 3), c2: mix(at.y, y, 2 / 3) }, false);
    at = next;
  };
  /** A rounded curve through places, going on from where the pen is. */
  const through = (places: readonly Place[]): void => {
    const [start] = places;
    if (start === undefined) return;
    if (at?.x !== start.x || at.y !== start.y) to(start.x, start.y);
    for (const { from, c1, c2, to: next } of monotoneSegments(places)) {
      draw({ from, to: next, c1: c1.y, c2: c2.y }, true);
      at = next;
    }
  };
  return { to, through, lift, done: (): CurveDrawing => ({ line: lines.join(""), areas, shape }) };
}

/** Days of a curve a view shows: from the last one that is not after its start to the first one not before its end. */
function daysIn(curve: DailyCurve, view: ChartView): readonly [from: number, to: number] {
  const day = (time: number): number => (time - curve.first) / DAY_MILLISECONDS;
  return [
    Math.max(0, Math.floor(day(view.time[0]) + 1e-6)),
    Math.min(curve.value.length - 1, Math.ceil(day(view.time[1]) - 1e-6)),
  ];
}

/**
 * Draws a curve as a view shows it. It is the one way a value line is drawn: at rest, and on every frame between two
 * periods, where the view is on its way from one to the other (motion/geometry-morph.ts, viewAt). Nothing is drawn below
 * `floor`, for a chart whose axis starts at zero. What the shading needs is left out where a line is not `shaded`.
 */
export function drawCurve(curve: DailyCurve, view: ChartView, floor = -Infinity, shaded = true): CurveDrawing {
  const { value, before, starts, first } = curve;
  const { x, y } = placedIn(view);
  const { plot } = view;
  const [from, to] = daysIn(curve, view);
  const place = (day: number): number => x(first + day * DAY_MILLISECONDS);
  const drawing = pen(plot, shaded);
  const valueAt = (day: number): number => Math.max(floor, value[day] as number);
  const beforeAt = (day: number): number => Math.max(floor, before[day] as number);
  const breaks = (day: number): boolean => day > from && (Number.isNaN(valueAt(day - 1)) || starts.has(day));
  const wide = (plot.width * DAY_MILLISECONDS) / (view.time[1] - view.time[0]);

  if (wide >= CURVE_FROM) {
    let run: { x: number; y: number }[] = [];
    const flush = (): void => {
      drawing.through(run);
      run = [];
    };
    for (let day = from; day <= to; day += 1) {
      if (Number.isNaN(valueAt(day)) || breaks(day)) {
        flush();
        drawing.lift();
      }
      if (Number.isNaN(valueAt(day))) continue;
      if (run.length > 0 && beforeAt(day) !== valueAt(day)) {
        run.push({ x: place(day), y: y(beforeAt(day)) });
        flush();
      }
      run.push({ x: place(day), y: y(valueAt(day)) });
    }
    flush();
  } else {
    // The stretches are counted from the first day of the history, so a moving view does not regroup the days.
    const each = Math.max(1, Math.ceil(COLUMN / wide));
    for (let day = from; day <= to;) {
      const end = Math.min(to, (Math.floor(day / each) + 1) * each - 1);
      let [low, high] = [day, day];
      let known = false;
      let next = day;
      for (; next <= end && !(next > day && breaks(next)); next += 1) {
        if (Number.isNaN(valueAt(next))) break;
        known = true;
        if (valueAt(next) < valueAt(low)) low = next;
        if (valueAt(next) > valueAt(high)) high = next;
      }
      if (breaks(day) || !known) drawing.lift();
      if (known) {
        // The way in: where money moved, the line steps on that day and not on the way to it.
        if (day > from && !breaks(day) && beforeAt(day) !== valueAt(day)) drawing.to(place(day), y(beforeAt(day)));
        for (const at of low < high ? [low, high] : low > high ? [high, low] : [low])
          drawing.to(place(at), y(valueAt(at)));
        if (next - 1 === to) drawing.to(place(to), y(valueAt(to)));
      }
      day = Math.max(next, day + 1);
    }
  }
  drawing.lift();
  return drawing.done();
}

/** Net invested as a view shows it: level, and a step on the day money moved. */
export function drawInvested(curve: DailyCurve, view: ChartView, floor = -Infinity): string {
  const { invested, starts, first } = curve;
  const { x, y } = placedIn(view);
  const [from, to] = daysIn(curve, view);
  const [left, right] = [view.plot.left, view.plot.left + view.plot.width];
  // It keeps to the plot as the value line does.
  const place = (day: number): number => Math.min(right, Math.max(left, x(first + day * DAY_MILLISECONDS)));
  let path = "";
  let held = NaN;
  for (let day = from; day <= to; day += 1) {
    const now = Math.max(floor, invested[day] as number);
    const anew = Number.isNaN(held) || (starts.has(day) && day > from);
    if (now === held && !anew) continue;
    if (x(first + day * DAY_MILLISECONDS) > right + EDGE) break;
    if (!Number.isNaN(held)) path += `H${place(anew || Number.isNaN(now) ? day - 1 : day).toFixed(2)}`;
    if (!Number.isNaN(now)) path += anew ? `M${xy(place(day), y(now))}` : `V${y(now).toFixed(2)}`;
    held = now;
  }
  return Number.isNaN(held) ? path : `${path}H${place(to).toFixed(2)}`;
}

/** How many places a line's strength is given at, from one side of the plot to the other. */
export const STRENGTH_STOPS = 80;
/** The tones of a known and an estimated stretch run into each other over this many units to each side. */
const EASE = 12;

/** How strong the line is at each stop across the plot: full where it is known, quieter where it is estimated. */
export function curveStrength(curve: DailyCurve, view: ChartView): readonly number[] | null {
  const { factual, first } = curve;
  if (factual === null) return null;
  const last = factual.length - 1;
  const span = (view.time[1] - view.time[0]) / DAY_MILLISECONDS;
  const start = (view.time[0] - first) / DAY_MILLISECONDS;
  // Where a day is wider than the ease, the change from one day to the next is ease enough, and a known day keeps its own.
  const reach = Math.max(0, (EASE * span) / view.plot.width - 0.5);
  // What lies under the days up to each of them, so the mean around a stop is one subtraction however many it covers.
  const base = Math.max(0, Math.floor(start - reach));
  const sums = [0];
  for (let day = base; day < last; day += 1)
    sums.push((sums.at(-1) as number) + ((factual[day] as number) + (factual[day + 1] as number)) / 2);
  const between = (at: number): number => {
    const day = Math.min(last - 1, Math.floor(at));
    const from = factual[day] ?? 1;
    return from + ((factual[day + 1] ?? from) - from) * (at - day);
  };
  const under = (at: number): number => {
    const day = Math.min(last, Math.floor(at));
    return (sums[day - base] as number) + (((factual[day] as number) + between(at)) / 2) * (at - day);
  };
  return Array.from({ length: STRENGTH_STOPS + 1 }, (_, stop) => {
    const at = start + (span * stop) / STRENGTH_STOPS;
    const low = Math.min(last, Math.max(base, at - reach));
    const high = Math.min(last, Math.max(base, at + reach));
    const mean = high - low < 0.01 ? between(low) : (under(high) - under(low)) / (high - low);
    return QUIET_STRENGTH + (1 - QUIET_STRENGTH) * mean;
  });
}
