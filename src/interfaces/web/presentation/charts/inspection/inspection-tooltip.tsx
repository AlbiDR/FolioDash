import type { ComponentChildren, JSX } from "preact";
import { useRef } from "preact/hooks";
import { glideOffset, useGlide, type GlidePosition } from "../motion/use-glide";
import "./inspection-tooltip.css";

/** One line of the tooltip: what is read and its value, already formatted and masked by the caller. */
export interface InspectionRow {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  /** The key to its line, where several lines are read side by side. */
  readonly mark?: ComponentChildren;
  /** Kept in place but never seen or read, so the tooltip keeps one size where a row has no value. */
  readonly reserved?: boolean;
}

/** How far past the middle of the plot (its share of the width) the card moves to the other side of the point. */
const SWITCH_AT = 0.56;

/** The side the card sits on at a position, keeping the current side while the position is near the middle. */
export function cardSide(current: "right" | "left", anchor: number): "right" | "left" {
  if (anchor > SWITCH_AT) return "left";
  if (anchor < 1 - SWITCH_AT) return "right";
  return current;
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
  /** Each label on a line of its own over its value, for a card that names one line of many: its name is never cut. */
  readonly stacked?: boolean;
}): JSX.Element {
  const tip = useRef<HTMLDivElement>(null);
  // The card changes side once the point is well past the middle, and back only once it is well before it, so a pointer
  // wavering around the middle does not hop the card across the point and back.
  const side = useRef<"right" | "left">(props.anchor < 0.5 ? "right" : "left");
  const before = side.current;
  side.current = cardSide(side.current, props.anchor);
  const flipped = side.current !== before;
  const placed = useRef<{ previous: GlidePosition | null; next: GlidePosition | null }>({ previous: null, next: null });
  useGlide(
    tip,
    (node) => {
      const next = node instanceof HTMLElement ? { x: node.offsetLeft, y: node.offsetTop } : null;
      placed.current = { previous: placed.current.next, next };
      return next;
    },
    // A change of side is a real move across the point, so it glides from where it was drawn even while the pointer is
    // moving continuously.
    (_node, next, offset, carried) => {
      const { previous } = placed.current;
      return flipped && previous !== null ? (glideOffset(previous, next, carried) ?? offset) : offset;
    },
  );
  return (
    <div
      ref={tip}
      class="chart-inspection-tooltip"
      aria-hidden="true"
      data-side={side.current}
      data-stacked={props.stacked === true ? "" : undefined}
      style={{
        "--chart-inspection-anchor": `${String(props.anchor * 100)}%`,
        "--chart-inspection-rows": props.stacked === true ? 1 : props.rows.length,
      }}
    >
      {props.rows.map((row) => (
        <div key={row.key} class={row.reserved === true ? "chart-inspection-value reserved" : "chart-inspection-value"}>
          {row.mark}
          <span>{row.label}</span>
          <strong>{row.value}</strong>
        </div>
      ))}
    </div>
  );
}
