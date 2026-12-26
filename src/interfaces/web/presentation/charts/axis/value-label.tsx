import type { JSX } from "preact";
import { axisLabelText } from "../../privacy/privacy-choice";

/**
 * How far below `y` the letters stand, in parts of their size: what `dominant-baseline` middle and central come to in
 * Inter. Written out, the browser can say where the letters stand, which the stand-in of a moving label needs.
 */
const DROP = { letters: "0.273em", line: "0.364em" } as const;

/** One label of a value axis, right-aligned at `x` and centered on its guide: the mask alone while amounts are hidden. */
export function ValueLabel(props: {
  readonly x: number;
  readonly y: number;
  readonly text: string;
  readonly hidden: boolean;
  /** Which middle stands on `y`: that of the small letters, or that of the whole line. */
  readonly middle: "letters" | "line";
}): JSX.Element {
  return (
    <text
      class={`chart-tick chart-value-label${props.hidden ? " masked" : ""}`}
      x={props.x}
      y={props.y}
      text-anchor="end"
      dy={DROP[props.middle]}
    >
      {axisLabelText(props.text, props.hidden)}
    </text>
  );
}
