import type { ChartGeometry } from "../line-chart-geometry";
import type { EstimatedGapPath } from "./estimated-gap";
import { estimateCoordinates } from "./estimated-gap-layer";
import { quietStretches } from "./market-day";

/** How strong the line is where all of it is estimated. At 0.25 it could not be seen on the dark theme. */
const QUIET_STRENGTH = 0.4;
/** How far the change of strength runs into each side, in pixels, so an estimated part never looks like a gap. */
const EASE = 30;
/** A stretch narrower than this, in pixels, never gets as quiet as a wide one. */
const NARROW = 8;
/** A day where only some funds are estimated is at least this quiet, or a small fund's missing price would not show. */
const LEAST_QUIET = 0.9;
const STOPS = 80;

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

/** The line is firm on published prices and quieter where it is estimated. Undefined where it has no prices at all. */
export function lineStrength(geometry: ChartGeometry, paths: readonly EstimatedGapPath[]): LineStrength | undefined {
  if (!paths.some(({ known }) => (known ?? []).length > 0)) return undefined;
  const x = (time: number): number => estimateCoordinates(geometry, time, 0)?.x ?? 0;
  const zones = quietStretches(paths).map(({ from, to, share }) => {
    const left = x(from);
    const right = x(to);
    const inside = Math.min(EASE, (right - left) / 2);
    return {
      left,
      right,
      reach: EASE + inside,
      share: (LEAST_QUIET + (1 - LEAST_QUIET) * share) * Math.min(1, (right - left) / NARROW),
    };
  });
  const { left, width } = geometry.plot;
  return {
    from: left,
    to: left + width,
    stops: Array.from({ length: STOPS + 1 }, (_, index) => {
      const at = left + (width * index) / STOPS;
      const quiet = zones.reduce((most, zone) => {
        if (at < zone.left - EASE || at > zone.right + EASE) return most;
        const part = eased((at - zone.left + EASE) / zone.reach) * eased((zone.right + EASE - at) / zone.reach);
        return Math.max(most, zone.share * part);
      }, 0);
      return 1 - (1 - QUIET_STRENGTH) * quiet;
    }),
  };
}
