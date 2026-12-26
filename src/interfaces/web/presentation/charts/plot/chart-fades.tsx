import { memo } from "preact/compat";
import type { JSX } from "preact";
import type { ChartGeometry } from "../line-chart-geometry";

/** Distance between hatch lines, in chart units. */
const HATCH_SPACING = 12;
/** How strong the hatch is from the top of the plot to its bottom: nothing at the edges, and in full between the thirds. */
const HATCH_FADE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.33, 0.34],
  [0.67, 0.34],
  [1, 0],
];
/** How far the hatch reaches past the plot's sides, in chart units: as far as the guides, which it lies between. */
const HATCH_REACH = 8;
/** The width of the fade at each side: this many units, or this part of a narrow plot. */
const SIDE = 120;
const SIDE_PART = 0.2;
/** In how many steps a side fades. One is about as wide as the distance between two lines, so none is seen. */
const SIDE_STEPS = 12;

/** The hatch as pieces of its lines, from the edge step at both sides to the middle, which is the last. */
export function hatchPieces(plot: ChartGeometry["plot"]): string[] {
  const { top, height } = plot;
  const [left, width] = [plot.left - HATCH_REACH, plot.width + 2 * HATCH_REACH];
  const [right, bottom] = [left + width, top + height];
  const step = Math.min(SIDE, width * SIDE_PART) / SIDE_STEPS;
  const at = (value: number): string => value.toFixed(1);
  return Array.from({ length: SIDE_STEPS + 1 }, (_, index) => {
    const [near, next] = [index * step, (index + 1) * step];
    const bands =
      index === SIDE_STEPS
        ? [[left + near, right - near] as const]
        : [[left + near, left + next] as const, [right - next, right - near] as const];
    const pieces: string[] = [];
    for (let x = left - height; x < right; x += HATCH_SPACING) {
      for (const [start, end] of bands) {
        const [from, to] = [Math.max(x, start), Math.min(x + height, end)];
        if (to > from) pieces.push(`M${at(from)} ${at(bottom - from + x)}L${at(to)} ${at(bottom - to + x)}`);
      }
    }
    return pieces.join("");
  });
}

/**
 * A diagonal hatch behind the plot, fading out toward all four edges (owner feedback 2026-12-10: the lines behind a chart
 * soft and shaded, never flat; 2026-12-26: cut off at the left and right they looked like a drawing that did not fit).
 * It is drawn as plain 45 degree lines with a gradient on the stroke from top to bottom, and toward the sides in pieces
 * that each are a little fainter, not as a rotated SVG pattern or under a mask: Safari draws a rotated pattern tile at a
 * lower resolution and the result bands into a coarse moire on a Retina screen.
 */
export const ChartBackdrop = memo(function ChartBackdrop(props: {
  readonly id: string;
  readonly plot: ChartGeometry["plot"];
}): JSX.Element {
  const { plot } = props;
  const fade = `${props.id}-hatch-fade`;
  return (
    <g class="chart-backdrop" aria-hidden="true">
      <defs>
        <linearGradient
          id={fade}
          gradientUnits="userSpaceOnUse"
          x1={0}
          x2={0}
          y1={plot.top}
          y2={plot.top + plot.height}
        >
          {HATCH_FADE.map(([offset, opacity]) => (
            <stop key={offset} class="chart-hatch-stop" offset={offset} stop-opacity={opacity} />
          ))}
        </linearGradient>
      </defs>
      {hatchPieces(plot).map((d, index) => (
        <path
          key={index}
          class="chart-hatch"
          d={d}
          stroke-opacity={Math.min(1, (index + 0.5) / SIDE_STEPS).toFixed(3)}
          style={{ stroke: `url(#${fade})` }}
        />
      ))}
    </g>
  );
});

/** Where the fill under a line is visible: strongest at the line, gone at the baseline, in steps that leave no visible edge. */
const AREA_FADE: readonly (readonly [number, number])[] = [
  [0, 0.3],
  [0.35, 0.16],
  [0.7, 0.06],
  [1, 0],
];

/** The gradient that fades the fill under a value line toward the baseline, in the colour of its series. */
export function AreaFade(props: { readonly id: string }): JSX.Element {
  return (
    <defs>
      <linearGradient id={props.id} x1={0} y1={0} x2={0} y2={1}>
        {AREA_FADE.map(([offset, opacity]) => (
          <stop key={offset} class="chart-area-stop" offset={offset} stop-opacity={opacity} />
        ))}
      </linearGradient>
    </defs>
  );
}
