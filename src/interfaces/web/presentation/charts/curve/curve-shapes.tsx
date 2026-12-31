import type { JSX } from "preact";
import { gray } from "../plot/area-shading";
import { LAYER_LIGHT, SIDE_FADE } from "../plot/area-shade";
import { RING_GROUPS, RING_KINDS, STRENGTH_OFFSETS } from "./curve-paint";

/**
 * The elements a value line is drawn with, all empty: `paintCurve` writes every path and color stop, at rest and on every
 * frame, so there is one place a drawing comes from.
 */
export function CurveShapes(props: {
  readonly id: string;
  /** The series the line belongs to. */
  readonly series: string;
  /** The line is quieter where it is estimated. */
  readonly graded: boolean;
  /** Shade the area under it. */
  readonly filled: boolean;
}): JSX.Element {
  const { id } = props;
  const [strength, picture, fade] = [`${id}-line-strength`, `${id}-area-shade`, `${id}-area-fade`];
  return (
    <>
      <defs>
        {props.graded && (
          <linearGradient id={strength} class="chart-line-strength" gradientUnits="userSpaceOnUse" y1={0} y2={0}>
            {STRENGTH_OFFSETS.map((offset) => (
              <stop key={offset} class="chart-area-stop" offset={offset} />
            ))}
          </linearGradient>
        )}
        {props.filled && (
          <>
            <mask id={picture}>
              {LAYER_LIGHT.map((light) => (
                <path key={light} class="area-layer" fill={gray(light)} />
              ))}
              <path class="area-cut" fill="none" stroke={gray(0)} />
            </mask>
            <linearGradient id={fade} class="chart-area-fade" gradientUnits="userSpaceOnUse" y1={0} y2={0}>
              {[...SIDE_FADE, ...SIDE_FADE].map((_, index) => (
                <stop key={index} class="chart-area-stop" />
              ))}
            </linearGradient>
          </>
        )}
      </defs>
      {props.filled && (
        <g class="area-shade" mask={`url(#${picture})`}>
          <path class="area-fill" style={{ fill: `url(#${fade})` }} />
        </g>
      )}
      {/* Stands in for the shading while the view moves (plot/moving-shade.ts). */}
      {props.filled && (
        <foreignObject class="area-moving" display="none">
          <canvas width={0} height={0} />
        </foreignObject>
      )}
      <path
        class="line filled-shape"
        data-curve={props.series}
        fill="none"
        {...(props.graded ? { style: { stroke: `url(#${strength})` } } : {})}
      />
    </>
  );
}

/** The rings on the points of the chosen step. Those of one kind are one path, however many they are. */
export function CurveRings(): JSX.Element {
  return (
    <>
      {RING_GROUPS.map((group) => (
        <g key={group} data-rings={group}>
          {RING_KINDS.map((kind) => (
            <path key={kind} class={`chart-ring is-${kind}`} data-ring={`${group}-${kind}`} />
          ))}
        </g>
      ))}
    </>
  );
}
