import type { JSX } from "preact";
import type { PlottedSeries } from "../line-chart-geometry";
import type { LineStrength } from "../estimate/line-strength";
import { AreaShading } from "./area-shading";

/** The value line drawn through the points of the chosen step with the days between them filled. */
export interface FilledLine {
  readonly paths: readonly string[];
  readonly areas: readonly string[];
  /** Absent where every part of the line is as strong as the others. */
  readonly strength?: LineStrength | undefined;
}

/**
 * A series' line and the area under the first one. Where a filled line is offered, it is the line drawn, keyed by
 * position, not by its drawing, so it keeps its elements when the axes change.
 */
export function SeriesShapes(props: {
  readonly id: string;
  readonly entry: PlottedSeries;
  readonly index: number;
  readonly fillFirst: boolean;
  readonly filled: FilledLine | null;
  /** The foot of the plot, which the fill reaches down to. */
  readonly foot: number;
}): JSX.Element {
  const { entry, filled } = props;
  const first = props.fillFirst && props.index === 0;
  const strength = filled?.strength;
  const paint = `${props.id}-line-strength`;
  return (
    <>
      {strength !== undefined && (
        <defs>
          <linearGradient
            id={paint}
            class="chart-line-strength"
            gradientUnits="userSpaceOnUse"
            x1={strength.from}
            x2={strength.to}
            y1={0}
            y2={0}
          >
            {strength.stops.map((opacity, at) => (
              <stop
                key={at}
                class="chart-area-stop"
                offset={at / (strength.stops.length - 1)}
                stop-opacity={opacity.toFixed(3)}
              />
            ))}
          </linearGradient>
        </defs>
      )}
      {first && (
        <AreaShading
          id={props.id}
          areas={(filled ?? entry).areas}
          lines={(filled ?? entry).paths}
          foot={props.foot}
          filled={filled !== null}
        />
      )}
      {(filled === null ? entry.paths : []).map((d) => (
        <path key={d} class="line" d={d} fill="none" />
      ))}
      {(filled === null ? [] : filled.paths).map((d, at) => (
        <path
          key={`filled-line-${String(at)}`}
          class="line filled-shape"
          d={d}
          fill="none"
          {...(strength === undefined ? {} : { style: { stroke: `url(#${paint})` } })}
        />
      ))}
    </>
  );
}
