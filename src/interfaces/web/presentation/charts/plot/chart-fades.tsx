import { memo } from "preact/compat";
import type { JSX } from "preact";
import type { ChartGeometry } from "../line-chart-geometry";

/**
 * Most statements in a line that still carry a ring each. It counts statements, not width: a width-dependent rule would
 * switch the rings on or off when the chart is first measured, and that switch would animate.
 */
export const RING_MAX_STATEMENTS = 24;
export const RING_RADIUS = 3.2;
/** Where a value line is solid: it fades out over the first and last tenth of the plot. */
const LINE_FADE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.1, 1],
  [0.9, 1],
  [1, 0],
];
/** Distance between hatch lines, in chart units. */
const HATCH_SPACING = 12;
/** How strong the hatch is, from nothing at the top to its strength over the middle third, and back to nothing. */
const HATCH_FADE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.33, 0.34],
  [0.67, 0.34],
  [1, 0],
];

/** The gradient that fades a value line out at both ends. It takes the colour of the series it is drawn in. */
export function LineFade(props: { readonly id: string; readonly plot: ChartGeometry["plot"] }): JSX.Element {
  const { plot } = props;
  return (
    <defs>
      <linearGradient
        id={props.id}
        gradientUnits="userSpaceOnUse"
        x1={plot.left}
        x2={plot.left + plot.width}
        y1={0}
        y2={0}
      >
        {LINE_FADE.map(([offset, opacity]) => (
          <stop key={offset} class="chart-fade-stop" offset={offset} stop-opacity={opacity} />
        ))}
      </linearGradient>
    </defs>
  );
}

/**
 * A diagonal hatch behind the plot in place of grid rules, fading out toward the top and bottom. The axis labels carry
 * the scale. It is drawn as plain 45 degree lines clipped to the plot, with a gradient on the stroke for the fade, and not
 * as a rotated SVG pattern under a mask: Safari draws a rotated pattern tile at a lower resolution and the result bands
 * into a coarse moire on a Retina screen.
 */
export const ChartBackdrop = memo(function ChartBackdrop(props: {
  readonly id: string;
  readonly plot: ChartGeometry["plot"];
}): JSX.Element {
  const { plot } = props;
  const clip = `${props.id}-hatch-clip`;
  const fade = `${props.id}-hatch-fade`;
  const bottom = plot.top + plot.height;
  const lines: string[] = [];
  for (let x = plot.left - plot.height; x < plot.left + plot.width; x += HATCH_SPACING) {
    lines.push(`M${String(x)} ${String(bottom)}L${String(x + plot.height)} ${String(plot.top)}`);
  }
  return (
    <g class="chart-backdrop" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <rect x={plot.left} y={plot.top} width={plot.width} height={plot.height} />
        </clipPath>
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1={0} x2={0} y1={plot.top} y2={bottom}>
          {HATCH_FADE.map(([offset, opacity]) => (
            <stop key={offset} class="chart-hatch-stop" offset={offset} stop-opacity={opacity} />
          ))}
        </linearGradient>
      </defs>
      <path class="chart-hatch" d={lines.join("")} clip-path={`url(#${clip})`} style={{ stroke: `url(#${fade})` }} />
    </g>
  );
});

/** Where the fill under a line is visible: strongest at the line, gone just above the baseline. */
const AREA_FADE: readonly (readonly [number, number])[] = [
  [0, 0.3],
  [0.92, 0],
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
