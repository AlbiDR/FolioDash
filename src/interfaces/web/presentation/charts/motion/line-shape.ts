import type { MorphTransform } from "./geometry-morph";

/**
 * A drawn line as a function of its place along the plot, so two drawings of one history with different points can be
 * compared, and mixed, at any place. Every line a chart draws is a chain of cubics whose control points sit at thirds
 * (a straight segment is one too), so a piece of it, and a mix of two of them, is again exactly such a cubic.
 */
export interface LinePiece {
  readonly start: number;
  readonly end: number;
  /** The heights at the start, the two control points and the end. */
  readonly y: Heights;
}
export type Heights = readonly [number, number, number, number];
export type Span = readonly [number, number];

/** The pieces in order along the plot. Where one ends before the next starts, the line is broken. */
export type LineShape = readonly LinePiece[];

/** How close two places are to be the same one, in chart units: well under the hundredth paths are written to. */
const SAME = 1e-3;

/** Reads the shape back from drawn paths (M, L, C and a closing Z). A vertical step has no width, so it is no piece. */
export function readShape(paths: readonly string[]): LineShape {
  const pieces: LinePiece[] = [];
  for (const path of paths) {
    let x = 0;
    let y = 0;
    for (const [, command, rest] of path.matchAll(/([MLC])([^MLCZ]*)/g)) {
      const numbers = (rest?.match(/-?[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
      const [toX = x, toY = y] = numbers.slice(-2);
      const third = (toY - y) / 3;
      const [c1 = y, c2 = toY] = command === "C" ? [numbers[1], numbers[3]] : [y + third, toY - third];
      if (command !== "M" && toX - x > SAME) pieces.push({ start: x, end: toX, y: [y, c1, c2, toY] });
      x = toX;
      y = toY;
    }
  }
  return pieces.toSorted((left, right) => left.start - right.start);
}

/** The shape as another drawing places it. */
export function moveShape(shape: LineShape, map: MorphTransform): LineShape {
  const x = (value: number): number => value * map.scaleX + map.translateX;
  const y = (value: number): number => value * map.scaleY + map.translateY;
  return shape.map((piece) => ({
    start: x(piece.start),
    end: x(piece.end),
    y: [y(piece.y[0]), y(piece.y[1]), y(piece.y[2]), y(piece.y[3])],
  }));
}

const between = (from: number, to: number, share: number): number => from + (to - from) * share;

export function mixHeights(from: Heights, to: Heights, share: number): Heights {
  return [
    between(from[0], to[0], share),
    between(from[1], to[1], share),
    between(from[2], to[2], share),
    between(from[3], to[3], share),
  ];
}

/** The part of a cubic between two shares of its way (de Casteljau, read as its polar form). */
function part(y: Heights, from: number, to: number): Heights {
  if (from <= 0 && to >= 1) return y;
  const polar = (a: number, b: number, c: number): number => {
    const [first, second, third] = [between(y[0], y[1], a), between(y[1], y[2], a), between(y[2], y[3], a)] as const;
    return between(between(first, second, b), between(second, third, b), c);
  };
  return [polar(from, from, from), polar(from, from, to), polar(from, to, to), polar(to, to, to)];
}

/** The heights of a piece between two places on it. */
export function heightsWithin(piece: LinePiece, start: number, end: number): Heights {
  const width = piece.end - piece.start;
  return part(piece.y, (start - piece.start) / width, (end - piece.start) / width);
}

/** The shape with its breaks bridged by straight pieces, so it has a height everywhere between its ends. */
function bridged(shape: LineShape): LineShape {
  return shape.flatMap((piece, index) => {
    const next = shape[index + 1];
    if (next === undefined || next.start - piece.end <= SAME) return [piece];
    const [from, to] = [piece.y[3], next.y[0]];
    const third = (to - from) / 3;
    return [piece, { start: piece.end, end: next.start, y: [from, from + third, to - third, to] as const }];
  });
}

/** A place along the plot where a shape starts to be drawn or stops, matched with the place it moves to or from. */
export interface MovingGap {
  readonly from: Span;
  readonly to: Span;
}

/** One piece of the way from one shape to another: its heights in each. */
export interface GlidePiece {
  readonly start: number;
  readonly end: number;
  readonly from: Heights;
  readonly to: Heights;
}

/** The way from one line to another, over the points of both. */
export interface LineGlide {
  readonly pieces: readonly GlidePiece[];
  readonly gaps: readonly MovingGap[];
}

interface Gap {
  readonly span: Span;
  /** The gap runs out of the drawing's view on this side, so where it ends there is not known. */
  readonly openStart: boolean;
  readonly openEnd: boolean;
}

/** Where a shape is not drawn within its own view. */
function gapsOf(shape: LineShape, view: Span): Gap[] {
  const first = shape[0];
  const last = shape.at(-1);
  if (first === undefined || last === undefined) return [];
  const gaps: Gap[] = [];
  if (first.start - view[0] > SAME) gaps.push({ span: [view[0], first.start], openStart: true, openEnd: false });
  shape.forEach((piece, index) => {
    const next = shape[index + 1];
    if (next !== undefined && next.start - piece.end > SAME)
      gaps.push({ span: [piece.end, next.start], openStart: false, openEnd: false });
  });
  if (view[1] - last.end > SAME) gaps.push({ span: [last.end, view[1]], openStart: false, openEnd: true });
  return gaps;
}

/** What a gap with no counterpart closes to: nothing, at its middle or at the edge of the view it runs out of. */
function closed({ span, openStart, openEnd }: Gap): Span {
  const at = openStart ? span[0] : openEnd ? span[1] : (span[0] + span[1]) / 2;
  return [at, at];
}

const overlap = (left: Span, right: Span): number => Math.min(left[1], right[1]) - Math.max(left[0], right[0]);

/**
 * Pairs the breaks of both shapes. A pair glides from one place to the other; a break only one of them has opens from
 * nothing or closes to it, unless it lies outside what the other drawing shows, where it simply is.
 */
function matchGaps(from: readonly Gap[], to: readonly Gap[], fromView: Span, toView: Span): MovingGap[] {
  const left = [...from];
  const pairs = to.map((gap): MovingGap => {
    const best = left.toSorted((a, b) => overlap(b.span, gap.span) - overlap(a.span, gap.span))[0];
    if (best === undefined || overlap(best.span, gap.span) <= 0)
      return { from: overlap(gap.span, fromView) > 0 ? closed(gap) : gap.span, to: gap.span };
    left.splice(left.indexOf(best), 1);
    // An end out of a drawing's view is wherever the other one knows it to be; out of both, the farther.
    const start: Span = [
      gap.openStart || !best.openStart ? best.span[0] : gap.span[0],
      best.openStart || !gap.openStart ? gap.span[0] : best.span[0],
    ];
    const end: Span = [
      gap.openEnd || !best.openEnd ? best.span[1] : gap.span[1],
      best.openEnd || !gap.openEnd ? gap.span[1] : best.span[1],
    ];
    const bothStart = gap.openStart && best.openStart ? Math.min(start[0], start[1]) : null;
    const bothEnd = gap.openEnd && best.openEnd ? Math.max(end[0], end[1]) : null;
    return { from: [bothStart ?? start[0], bothEnd ?? end[0]], to: [bothStart ?? start[1], bothEnd ?? end[1]] };
  });
  const lone = left.map((gap): MovingGap => ({
    from: gap.span,
    to: overlap(gap.span, toView) > 0 ? closed(gap) : gap.span,
  }));
  return [...pairs, ...lone];
}

/** Reads the heights of a bridged shape piece by piece, in order; past its ends it has none. */
function reader(shape: LineShape): (start: number, end: number) => Heights | null {
  let at = 0;
  return (start, end) => {
    const middle = (start + end) / 2;
    while (at < shape.length && (shape[at] as LinePiece).end < middle) at += 1;
    const piece = shape[at];
    return piece === undefined || piece.start > middle ? null : heightsWithin(piece, start, end);
  };
}

const flat = (y: Heights): boolean => y.every((height) => Math.abs(height - y[0]) < SAME);

/**
 * The way from one line to another, both placed in one drawing and each with the span of the plot it showed. Both are
 * split at the points of both, where each keeps its exact shape: a coarser line's height at a finer point is the one on
 * its own segment. Where only one of them reaches, the line keeps that one's shape, joined to the other's end.
 */
export function planGlide(from: LineShape, to: LineShape, fromView: Span, toView: Span): LineGlide | null {
  if (from.length === 0 || to.length === 0) return null;
  const [whole, target] = [bridged(from), bridged(to)];
  const places = [...whole, ...target].flatMap(({ start, end }) => [start, end]).toSorted((a, b) => a - b);
  const [readFrom, readTo] = [reader(whole), reader(target)];
  const raw: { start: number; end: number; from: Heights | null; to: Heights | null }[] = [];
  let start = places[0] as number;
  for (const place of places) {
    if (place - start <= SAME) continue;
    raw.push({ start, end: place, from: readFrom(start, place), to: readTo(start, place) });
    start = place;
  }
  const both = raw.filter((piece) => piece.from !== null && piece.to !== null);
  const [first, last] = [both[0], both.at(-1)];
  // How far apart the two lines are where the shorter one ends, on each side; two that never meet are joined nowhere.
  const apart = (piece: (typeof raw)[number] | undefined, side: 0 | 3): number =>
    piece?.from == null || piece.to === null ? 0 : piece.to[side] - piece.from[side];
  const [before, after] = [apart(first, 0), apart(last, 3)];
  const shifted = (y: Heights, by: number): Heights => [y[0] + by, y[1] + by, y[2] + by, y[3] + by];
  const pieces: GlidePiece[] = [];
  for (const piece of raw) {
    const gap = first !== undefined && piece.start < first.start ? before : after;
    const own = piece.from ?? (piece.to === null ? null : shifted(piece.to, -gap));
    const other = piece.to ?? (piece.from === null ? null : shifted(piece.from, gap));
    if (own === null || other === null) continue;
    const previous = pieces.at(-1);
    // A held value split at the other drawing's points is one piece again, so a stepped line stays a handful of them.
    const same =
      previous !== undefined &&
      flat([previous.from[0], previous.from[3], own[0], own[3]]) &&
      flat([previous.to[0], previous.to[3], other[0], other[3]]) &&
      flat(own) &&
      flat(other);
    if (same) pieces[pieces.length - 1] = { ...previous, end: piece.end };
    else pieces.push({ start: piece.start, end: piece.end, from: own, to: other });
  }
  return { pieces, gaps: matchGaps(gapsOf(from, fromView), gapsOf(to, toView), fromView, toView) };
}

/** The stretches of `view` where the line is drawn at `share` of the way, in order. */
function drawnSpans(glide: LineGlide, view: Span, share: number): Span[] {
  const first = glide.pieces[0];
  const last = glide.pieces.at(-1);
  if (first === undefined || last === undefined) return [];
  const gaps = glide.gaps
    .map(({ from, to }): Span => [between(from[0], to[0], share), between(from[1], to[1], share)])
    .filter(([start, end]) => end - start > SAME)
    .toSorted((a, b) => a[0] - b[0]);
  const spans: Span[] = [];
  let at = Math.max(view[0], first.start);
  const end = Math.min(view[1], last.end);
  for (const [from, to] of gaps) {
    if (from - at > SAME && from < end) spans.push([at, from]);
    at = Math.max(at, to);
  }
  if (end - at > SAME) spans.push([at, end]);
  return spans;
}

/** The height of the line at a place, `share` of the way; past its ends, the height at the nearer end. */
export function heightAt(glide: LineGlide, place: number, share: number): number {
  // The last piece that starts here or before: at a step, the height after it.
  let [low, high] = [0, glide.pieces.length - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if ((glide.pieces[middle] as GlidePiece).start <= place + SAME) low = middle;
    else high = middle - 1;
  }
  const piece = glide.pieces[low];
  if (piece === undefined) return 0;
  const at = Math.min(piece.end, Math.max(piece.start, place));
  return heightsWithin({ ...piece, y: mixHeights(piece.from, piece.to, share) }, at, at)[0];
}

/** The line and the fill under it, down to `foot`, `share` of the way and only where `view` shows it. */
export function drawGlide(
  glide: LineGlide,
  view: Span,
  share: number,
  foot: number,
): { readonly line: string; readonly area: string } {
  const at = (x: number, y: number): string => `${x.toFixed(4)},${y.toFixed(4)}`;
  let line = "";
  let area = "";
  let index = 0;
  for (const [start, end] of drawnSpans(glide, view, share)) {
    let run = "";
    let height = NaN;
    while (index < glide.pieces.length && (glide.pieces[index] as GlidePiece).end <= start + SAME) index += 1;
    for (; index < glide.pieces.length; index += 1) {
      const piece = glide.pieces[index] as GlidePiece;
      if (piece.start >= end - SAME) break;
      const [from, to] = [Math.max(start, piece.start), Math.min(end, piece.end)];
      const y = heightsWithin({ ...piece, y: mixHeights(piece.from, piece.to, share) }, from, to);
      if (run === "") run = `M${at(from, y[0])}`;
      else if (Math.abs(y[0] - height) > SAME) run += `L${at(from, y[0])}`;
      const third = (to - from) / 3;
      const straight = Math.abs(y[1] - between(y[0], y[3], 1 / 3)) + Math.abs(y[2] - between(y[0], y[3], 2 / 3)) < SAME;
      run += straight ? `L${at(to, y[3])}` : `C${at(from + third, y[1])},${at(to - third, y[2])},${at(to, y[3])}`;
      height = y[3];
      if (piece.end > end + SAME) break;
    }
    if (run === "") continue;
    line += run;
    area += `${run}L${at(end, foot)}L${at(start, foot)}Z`;
  }
  return { line, area };
}
