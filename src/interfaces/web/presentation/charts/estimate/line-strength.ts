import type { ChartGeometry } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateCoordinates } from "./estimated-gap-layer";
import { estimatedStretches, leavesDaysOut, lineSegments } from "./market-day";

/** How strong the line is where all of it is estimated. At 0.25 it could not be seen on the dark theme. */
export const QUIET_STRENGTH = 0.4;
/** The longest change from a known day into an estimated stretch, in pixels, so the stretch never looks like a gap. */
const EASE = 30;
const STOPS = 160;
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

/** Day by day. The change happens inside the estimated stretch, so a known day keeps its own strength. */
function dailyReader(paths: readonly EstimatedGapPath[], x: (time: number) => number): Reader {
  const along = alongOf(
    estimatedStretches(paths).map((stretch) => {
      const left = x(stretch.from);
      const right = x(stretch.to);
      // A third at most, so the middle of even a short stretch reaches its own strength at every width.
      return { ...stretch, left, right, ease: Math.min(EASE, (right - left) / 3) };
    }),
  );
  return (at) => {
    const found = along(at);
    if (found === undefined) return 1;
    const { left, right, start, end, gap, ease } = found;
    if (!gap) return start + (end - start) * eased((at - left) / (right - left));
    return start * (1 - eased((at - left) / ease)) + end * (1 - eased((right - at) / ease));
  };
}

/** Piece by piece, one tone for each. */
function segmentReader(paths: readonly EstimatedGapPath[], x: (time: number) => number): Reader {
  const along = alongOf(lineSegments(paths).map(({ from, to, factual }) => ({ left: x(from), right: x(to), factual })));
  return (at) => along(at)?.factual ?? 1;
}

/**
 * The line is as strong as it can be trusted (owner, 2026-12-29): full on a statement and on a price for every fund, in
 * between where some funds have a price, and quietest where nothing is known. Where a step draws one point for a month or
 * a week, each piece between two points has one tone: day by day it would look dashed, which means net invested.
 * Undefined where the line has no prices at all.
 */
export function lineStrength(geometry: ChartGeometry, paths: readonly EstimatedGapPath[]): LineStrength | undefined {
  if (!paths.some(({ known }) => (known ?? []).length > 0)) return undefined;
  const x = (time: number): number => estimateCoordinates(geometry, time, 0)?.x ?? 0;
  const { left, width } = geometry.plot;
  const stepped = leavesDaysOut(paths);
  const factualAt = (stepped ? segmentReader : dailyReader)(paths, x);
  const apart = width / STOPS / READS;
  const reads = Array.from({ length: STOPS * READS }, (_, index) => factualAt(left + (index + 0.5) * apart));
  // Each stop is the middle of what lies around it. The tones of two pieces run into each other over `EASE`.
  const half = Math.max(READS / 2, stepped ? Math.round(EASE / 2 / apart) : 0);
  return {
    from: left,
    to: left + width,
    stops: Array.from({ length: STOPS + 1 }, (_, index) => {
      const around = reads.slice(Math.max(0, index * READS - half), index * READS + half);
      const factual = around.reduce((sum, read) => sum + read, 0) / around.length;
      return QUIET_STRENGTH + (1 - QUIET_STRENGTH) * factual;
    }),
  };
}
