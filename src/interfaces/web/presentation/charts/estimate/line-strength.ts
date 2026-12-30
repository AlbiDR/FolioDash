import type { ChartGeometry } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { type EstimatedStretch, estimatedStretches, leavesDaysOut, lineSegments } from "./market-day";

/** How strong the line is where all of it is estimated. At 0.25 it could not be seen on the dark theme. */
const QUIET_STRENGTH = 0.4;
/** The longest change from a known day into an estimated stretch, in pixels, so the stretch never looks like a gap. */
const EASE = 30;
/** How many places a strength is given at, from one side of the plot to the other. */
export const STOPS = 160;
/** How many places are read for each stop, so a stretch narrower than a stop still counts for what it is. */
const READS = 8;

/** The strength of a line from one side of its plot to the other, as the stops of a gradient. */
export interface LineStrength {
  readonly from: number;
  readonly to: number;
  readonly stops: readonly number[];
}

/** From 0 to 1 with no corner at either end. */
function eased(part: number): number {
  const at = Math.max(0, Math.min(1, part));
  return at * at * at * (at * (6 * at - 15) + 10);
}

/** How factual the line is at a place in pixels, from 0 to 1. The places are asked for from left to right. */
type Reader = (at: number) => number;

/** The first of the pieces that has not ended before a place, for places asked for from left to right. */
function alongOf<Piece extends { readonly left: number; readonly right: number }>(pieces: readonly Piece[]) {
  let index = 0;
  return (at: number): Piece | undefined => {
    while ((pieces[index]?.right ?? Infinity) < at) index++;
    const piece = pieces[index];
    return piece === undefined || at < piece.left ? undefined : piece;
  };
}

/** Where a line is factual and where it is not, in time: worked out once, and looked at in any period (`strengthIn`). */
export interface LineTones {
  /** The line leaves days out, so each piece between two points has one tone. */
  readonly stepped: boolean;
  /** `start` and `end` are how factual its two ends are, from 0 to 1; between them nothing is known where it is a `gap`. */
  readonly pieces: readonly EstimatedStretch[];
}

/** The tones of a line; null where it has no prices and leaves no days out, so all of it is as strong. */
export function lineTones(paths: readonly EstimatedGapPath[]): LineTones | null {
  if (!paths.some(({ known }) => (known ?? []).length > 0)) return null;
  if (!leavesDaysOut(paths)) return { stepped: false, pieces: estimatedStretches(paths) };
  const pieces = lineSegments(paths).map(({ from, to, factual }) => ({
    ...{ from, to, start: factual, end: factual, gap: false },
  }));
  return { stepped: true, pieces };
}

/** How factual the line is at a place. The change happens inside an estimated stretch, so a known day keeps its own strength. */
function readerOf({ stepped, pieces }: LineTones, x: (time: number) => number): Reader {
  const along = alongOf(
    pieces.map((piece) => {
      const left = x(piece.from);
      const right = x(piece.to);
      // A third at most, so the middle of even a short stretch reaches its own strength at every width.
      return { ...piece, left, right, ease: Math.min(EASE, (right - left) / 3) };
    }),
  );
  return (at) => {
    const found = along(at);
    if (found === undefined) return 1;
    const { left, right, start, end, gap, ease } = found;
    if (stepped) return start;
    if (!gap) return start + (end - start) * eased((at - left) / (right - left));
    return start * (1 - eased((at - left) / ease)) + end * (1 - eased((right - at) / ease));
  };
}

/**
 * The line is as strong as it can be trusted (owner, 2026-12-29): full on a statement and on a price for every fund, in
 * between where some funds have a price, and quietest where nothing is known. Where a step draws one point for a month or
 * a week, each piece between two points has one tone: day by day it would look dashed, which means net invested.
 * Given as the stops of a gradient from one side of the plot to the other.
 */
export function strengthIn(
  tones: LineTones,
  [begin, finish]: readonly [begin: number, finish: number],
  { left, width }: { readonly left: number; readonly width: number },
): readonly number[] {
  const x = (time: number): number => left + ((time - begin) / (finish - begin)) * width;
  const pieces = tones.pieces.filter(({ from, to }) => to >= begin && from <= finish);
  const factualAt = readerOf({ ...tones, pieces }, x);
  const apart = width / STOPS / READS;
  const reads = Array.from({ length: STOPS * READS }, (_, index) => factualAt(left + (index + 0.5) * apart));
  // Each stop is the middle of what lies around it. The tones of two pieces run into each other over `EASE`.
  const half = Math.max(READS / 2, tones.stepped ? Math.round(EASE / 2 / apart) : 0);
  return Array.from({ length: STOPS + 1 }, (_, index) => {
    const around = reads.slice(Math.max(0, index * READS - half), index * READS + half);
    const factual = around.reduce((sum, read) => sum + read, 0) / around.length;
    return QUIET_STRENGTH + (1 - QUIET_STRENGTH) * factual;
  });
}

/** The strength of a line drawn from its points, for a chart that has no curve. */
export function lineStrength(geometry: ChartGeometry, paths: readonly EstimatedGapPath[]): LineStrength | undefined {
  const tones = lineTones(paths);
  const { left, width } = geometry.plot;
  if (tones === null || geometry.domain === null) return undefined;
  return { from: left, to: left + width, stops: strengthIn(tones, geometry.domain.time, { left, width }) };
}
