import type { JSX } from "preact";
import { useRef } from "preact/hooks";
import { useGlide } from "../motion/use-glide";
import "./inspection-tooltip.css";

/** One line of the tooltip: what is read and its value, already formatted and masked by the caller. */
export interface InspectionRow {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  /** Kept in place but never seen or read, so the tooltip keeps one size where a row has no value. */
  readonly reserved?: boolean;
}

/**
 * The values of the observation being inspected, in a card beside it. Every chart that is read by pointing uses this one
 * card, so a change to it reaches them all. It says what was read and nothing else: the date pill on the time axis says
 * when, so the card carries no date. It is laid out exactly beside the observation; moving to the next one glides the
 * drawing, and the values change at once. `anchor` is the observation's share of the plot's width.
 */
export function InspectionTooltip(props: {
  /** Position along the plot, 0 to 1. The card sits on whichever side has more room. */
  readonly anchor: number;
  readonly rows: readonly InspectionRow[];
}): JSX.Element {
  const tip = useRef<HTMLDivElement>(null);
  useGlide(tip, (node) => (node instanceof HTMLElement ? { x: node.offsetLeft, y: node.offsetTop } : null));
  return (
    <div
      ref={tip}
      class="chart-inspection-tooltip"
      aria-hidden="true"
      data-side={props.anchor < 0.5 ? "right" : "left"}
      style={{ "--chart-inspection-anchor": `${String(props.anchor * 100)}%` }}
    >
      {props.rows.map((row) => (
        <div key={row.key} class={row.reserved === true ? "chart-inspection-value reserved" : "chart-inspection-value"}>
          <span>{row.label}</span>
          <strong>{row.value}</strong>
        </div>
      ))}
    </div>
  );
}
