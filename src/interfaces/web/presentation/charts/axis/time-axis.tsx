import type { JSX, RefObject } from "preact";
import type { PositionedAxisLabel } from "./axis-labels";

/**
 * The labels along a time axis, shared by every chart with one. Labels that would collide stay hidden, and the
 * ones a popup would cover step aside while it is there (inspection/use-labels-aside.ts). Presentation only: positions and text are the data's.
 */
export function TimeAxis(props: {
  readonly group: RefObject<SVGGElement | null>;
  readonly labels: readonly PositionedAxisLabel[];
  readonly y: number;
}): JSX.Element {
  return (
    <g ref={props.group} class="chart-time-axis" aria-hidden="true">
      {props.labels.map((label) => (
        <text
          key={label.key}
          data-axis-key={label.key}
          data-width={label.width}
          class="chart-tick"
          x={label.x}
          y={props.y}
          text-anchor="middle"
          visibility={label.visible ? "visible" : "hidden"}
        >
          {label.text}
        </text>
      ))}
    </g>
  );
}
