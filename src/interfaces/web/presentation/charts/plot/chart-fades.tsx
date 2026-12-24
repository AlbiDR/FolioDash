import { memo } from "preact/compat";
import type { JSX } from "preact";
import type { ChartGeometry } from "../line-chart-geometry";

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
/**
 * How strong the hatch is, by distance from the plot's centre: its strength over the middle, then down to nothing at the
 * top and bottom edges. The gradient's ellipse reaches as far sideways as the plot is wide, so at the left and right edges
 * the hatch keeps about three quarters of its strength: a softening, not a fade to nothing.
 */
const HATCH_FADE: readonly (readonly [number, number])[] = [
  [0, 0.34],
  [0.34, 0.34],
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
 * A diagonal hatch behind the plot in place of grid rules, fading out toward the top and bottom and softened toward the
 * left and right (owner feedback 2026-12-10: the lines behind a chart soft and shaded, never flat). The axis labels carry
 * the scale. It is drawn as plain 45 degree lines clipped to the plot, with one elliptical gradient on the stroke for
 * the fade, and not as a rotated SVG pattern or under a mask: Safari draws a rotated pattern tile at a lower resolution
 * and the result bands into a coarse moire on a Retina screen.
 */
export const ChartBackdrop = memo(function ChartBackdrop(props: {
  readonly id: string;
  readonly plot: ChartGeometry["plot"];
}): JSX.Element {
  const { plot } = props;
  const clip = `${props.id}-hatch-clip`;
  const fade = `${props.id}-hatch-fade`;
  const bottom = plot.top + plot.height;
  const centre = { x: plot.left + plot.width / 2, y: plot.top + plot.height / 2 };
  // The ellipse's sideways radius is the plot's whole width, so its edges sit halfway out.
  const stretch = plot.height > 0 ? (2 * plot.width) / plot.height : 1;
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
        <radialGradient
          id={fade}
          gradientUnits="userSpaceOnUse"
          cx={centre.x}
          cy={centre.y}
          r={plot.height / 2}
          gradientTransform={`translate(${String(centre.x)} ${String(centre.y)}) scale(${String(stretch)} 1) translate(${String(-centre.x)} ${String(-centre.y)})`}
        >
          {HATCH_FADE.map(([offset, opacity]) => (
            <stop key={offset} class="chart-hatch-stop" offset={offset} stop-opacity={opacity} />
          ))}
        </radialGradient>
      </defs>
      <path class="chart-hatch" d={lines.join("")} clip-path={`url(#${clip})`} style={{ stroke: `url(#${fade})` }} />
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
