import type { ChartGeometry } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateCoordinates } from "./estimated-gap-layer";
import { estimatedStretches } from "./market-day";

/** How strong the line is where all of it is estimated. At 0.25 it could not be seen on the dark theme. */
const QUIET_STRENGTH = 0.4;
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

/**
 * The line is as strong as its value is factual (owner, 2026-12-29): full on a statement and on a price for every fund,
 * in between where some funds have a price, and quietest where none has. The change happens inside the estimated
 * stretch, so a known day keeps its own strength. Undefined where the line has no prices at all.
 */
export function lineStrength(geometry: ChartGeometry, paths: readonly EstimatedGapPath[]): LineStrength | undefined {
  if (!paths.some(({ known }) => (known ?? []).length > 0)) return undefined;
  const x = (time: number): number => estimateCoordinates(geometry, time, 0)?.x ?? 0;
  const zones = estimatedStretches(paths).map((stretch) => {
    const left = x(stretch.from);
    const right = x(stretch.to);
    // A third of a weekend is one day, so Saturday and Sunday are read at their own strength at every width.
    return { ...stretch, left, right, ease: Math.min(EASE, (right - left) / 3) };
  });
  let zone = 0;
  /** How factual the line is at a place. The places are asked for from left to right. */
  const factualAt = (at: number): number => {
    while ((zones[zone]?.right ?? Infinity) < at) zone++;
    const found = zones[zone];
    if (found === undefined || at < found.left) return 1;
    const { left, right, start, end, gap, ease } = found;
    if (!gap) return start + (end - start) * eased((at - left) / (right - left));
    return start * (1 - eased((at - left) / ease)) + end * (1 - eased((right - at) / ease));
  };
  const { left, width } = geometry.plot;
  const between = width / STOPS;
  return {
    from: left,
    to: left + width,
    stops: Array.from({ length: STOPS + 1 }, (_, index) => {
      let factual = 0;
      for (let read = 0; read < READS; read++)
        factual += factualAt(left + between * (index - 0.5 + (read + 0.5) / READS));
      return QUIET_STRENGTH + (1 - QUIET_STRENGTH) * (factual / READS);
    }),
  };
}
