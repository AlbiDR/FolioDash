import type { JSX } from "preact";
import { memo } from "preact/compat";
import { readShape } from "../motion/line-shape";
import { areaShade, LAYER_LIGHT, sideStops, STRONGEST } from "./area-shade";

export const gray = (light: number): string => {
  const level = String(Math.round(light * 255));
  return `rgb(${level} ${level} ${level})`;
};

/**
 * The fill under a value line, in the color of its series (area-shade.ts). A change of period moves the fill and lays the
 * shading anew on every frame (camera-paint.ts).
 */
export const AreaShading = memo(function AreaShading(props: {
  readonly id: string;
  readonly areas: readonly string[];
  /** The line over the fill, which the color starts below. */
  readonly lines: readonly string[];
  readonly foot: number;
  /** The shape changes with the axes and keeps its element, as the filled line does. */
  readonly filled: boolean;
}): JSX.Element | null {
  const shade = areaShade(props.areas, readShape(props.areas), props.foot);
  if (shade === null) return null;
  const [picture, fade] = [`${props.id}-area-shade`, `${props.id}-area-fade`];
  return (
    <g class={props.filled ? "area-shade filled-shape" : "area-shade"}>
      <defs>
        <mask id={picture}>
          {shade.layers.map((d, index) => (
            <path key={index} class="area-layer" d={d} fill={gray(LAYER_LIGHT[index] ?? 0)} />
          ))}
          {/* Black lets nothing through: the color starts at the line's lower edge, not at its middle, where it showed
              through the lower half of a line that is quiet because it is estimated. */}
          {props.lines.map((d, index) => (
            <path key={`cut-${String(index)}`} class="area-cut" d={d} fill="none" stroke={gray(0)} />
          ))}
        </mask>
        <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1={shade.start} x2={shade.end} y1={0} y2={0}>
          {sideStops(shade.side).map(([offset, opacity], index) => (
            <stop key={index} class="chart-area-stop" offset={offset} stop-opacity={(opacity * STRONGEST).toFixed(4)} />
          ))}
        </linearGradient>
      </defs>
      {/* The shape under the line, which a change of period moves and the shading is laid by. It is not drawn itself. */}
      {props.areas.map((d, index) => (
        <path key={index} class="area" d={d} fill="none" />
      ))}
      <g mask={`url(#${picture})`}>
        {shade.fills.map((d, index) => (
          <path key={index} class="area-fill" d={d} style={{ fill: `url(#${fade})` }} />
        ))}
      </g>
    </g>
  );
});
