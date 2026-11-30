import type { JSX, RefObject } from "preact";
import type { PositionedAxisLabel } from "./axis-labels";
import { labelOpacity } from "./pill-fade";

/**
 * The labels along a time axis, shared by every chart with one. Labels that would collide stay hidden, and while the
 * date pill is shown the labels around it fade out and back in. Presentation only: positions and text are the data's.
 */
export function TimeAxis(props: {
  readonly group: RefObject<SVGGElement | null>;
  readonly labels: readonly PositionedAxisLabel[];
  readonly y: number;
  /** Where the date pill is, in the same units as the labels; null when none is shown. */
  readonly pill?: { readonly x: number; readonly text: string } | null;
}): JSX.Element {
  return (
    <g ref={props.group} class="chart-time-axis" aria-hidden="true">
      {props.labels.map((label) => (
        <text
          key={label.key}
          data-axis-key={label.key}
          class="chart-tick"
          x={label.x}
          y={props.y}
          text-anchor="middle"
          visibility={label.visible ? "visible" : "hidden"}
          style={{ opacity: labelOpacity(label, props.pill ?? null) }}
        >
          {label.text}
        </text>
      ))}
    </g>
  );
}
