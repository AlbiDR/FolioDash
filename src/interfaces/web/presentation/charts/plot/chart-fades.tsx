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
/** Where the hatch is solid: it fades out over the top and bottom third of the plot. */
const HATCH_FADE: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.33, 1],
  [0.67, 1],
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

/** A diagonal hatch behind the plot in place of grid rules, fading out toward the top and bottom. The axis labels carry the scale. */
export function ChartBackdrop(props: { readonly id: string; readonly plot: ChartGeometry["plot"] }): JSX.Element {
  const { plot } = props;
  const hatch = `${props.id}-hatch`;
  const fade = `${props.id}-hatch-fade`;
  return (
    <g class="chart-backdrop" aria-hidden="true">
      <defs>
        <pattern id={hatch} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line class="chart-hatch" x1={0} y1={0} x2={0} y2={6} />
        </pattern>
        <linearGradient
          id={`${fade}-gradient`}
          gradientUnits="userSpaceOnUse"
          x1={0}
          x2={0}
          y1={plot.top}
          y2={plot.top + plot.height}
        >
          {HATCH_FADE.map(([offset, opacity]) => (
            <stop key={offset} class="chart-backdrop-stop" offset={offset} stop-opacity={opacity} />
          ))}
        </linearGradient>
        <mask id={fade}>
          <rect x={plot.left} y={plot.top} width={plot.width} height={plot.height} fill={`url(#${fade}-gradient)`} />
        </mask>
      </defs>
      <rect
        x={plot.left}
        y={plot.top}
        width={plot.width}
        height={plot.height}
        fill={`url(#${hatch})`}
        mask={`url(#${fade})`}
      />
    </g>
  );
}
