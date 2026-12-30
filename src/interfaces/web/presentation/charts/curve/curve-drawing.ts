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

const xy = (x: number, y: number): string => `${x.toFixed(2)},${y.toFixed(2)}`;

/** Collects a line piece by piece: what is drawn, what lies under it, and its shape for the shading. */
function pen(foot: number) {
  const lines: string[] = [];
  const areas: string[] = [];
  const shape: LinePiece[] = [];
  let path = "";
  let begun = 0;
  let at: { readonly x: number; readonly y: number } | null = null;
  const lift = (): void => {
    if (at !== null && path.length > 0 && at.x > begun) {
      lines.push(path);
      areas.push(`${path}L${xy(at.x, foot)}L${xy(begun, foot)}Z`);
    }
    path = "";
    at = null;
  };
  const to = (x: number, y: number): void => {
    if (at === null) {
      path = `M${xy(x, y)}`;
      begun = x;
    } else {
      path += `L${xy(x, y)}`;
      const third = (y - at.y) / 3;
      if (x > at.x) shape.push({ start: at.x, end: x, y: [at.y, at.y + third, y - third, y] });
    }
    at = { x, y };
  };
  /** A rounded curve through places, going on from where the pen is. */
  const through = (places: readonly { readonly x: number; readonly y: number }[]): void => {
    const [start] = places;
    if (start === undefined) return;
    to(start.x, start.y);
    for (const { from, c1, c2, to: end } of monotoneSegments(places)) {
      path += `C${xy(c1.x, c1.y)} ${xy(c2.x, c2.y)} ${xy(end.x, end.y)}`;
      shape.push({ start: from.x, end: end.x, y: [from.y, c1.y, c2.y, end.y] });
      at = end;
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
 * periods, where the view is on its way from one to the other (motion/geometry-morph.ts, viewAt).
 */
export function drawCurve(curve: DailyCurve, view: ChartView): CurveDrawing {
  const { value, before, starts, first } = curve;
  const { x, y } = placedIn(view);
  const { plot } = view;
  const [from, to] = daysIn(curve, view);
  const place = (day: number): number => x(first + day * DAY_MILLISECONDS);
  const drawing = pen(plot.top + plot.height);
  const valueAt = (day: number): number => value[day] as number;
  const beforeAt = (day: number): number => before[day] as number;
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
export function drawInvested(curve: DailyCurve, view: ChartView): string {
  const { invested, starts, first } = curve;
  const { x, y } = placedIn(view);
  const [from, to] = daysIn(curve, view);
  const place = (day: number): number => x(first + day * DAY_MILLISECONDS);
  let path = "";
  let held = NaN;
  for (let day = from; day <= to; day += 1) {
    const now = invested[day] as number;
    const anew = Number.isNaN(held) || (starts.has(day) && day > from);
    if (now === held && !anew) continue;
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
