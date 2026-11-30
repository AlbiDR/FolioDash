import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { useGlide } from "../motion/use-glide";

/** The pill is kept this far (rem) from either edge of the plot, so it never leaves the card. */
const EDGE = "3rem";

/**
 * The date of the observation being inspected, sitting on the time axis under the crosshair. It is laid out on the
 * exact observation: moving to another one glides the drawing across, and each character that changes rolls in from
 * the side the date came from. Reduced motion draws both at once. `anchor` is the observation's share of the width.
 */
export function DatePill(props: {
  readonly text: string;
  /** Position along the plot, 0 to 1. */
  readonly anchor: number;
  /** Distance from the top of the plot, 0 to 1, where the axis labels sit. */
  readonly row: number;
  /** Orders the dates, so a later one rolls in from below. */
  readonly order: number;
}): JSX.Element {
  const pill = useRef<HTMLSpanElement>(null);
  const [motion] = useState(() => createMotion());
  const previous = useRef({ text: props.text, order: props.order });
  useGlide(pill, (node) => (node instanceof HTMLElement ? { x: node.offsetLeft, y: node.offsetTop } : null));
  useLayoutEffect(() => {
    const node = pill.current;
    const { text: before, order } = previous.current;
    previous.current = { text: props.text, order: props.order };
    if (node === null || before === props.text) return;
    const forward = props.order >= order;
    const style = getComputedStyle(node);
    node.querySelectorAll<HTMLElement>("[data-char]").forEach((character, index) => {
      if (before[index] === character.textContent) return;
      motion.play(
        character,
        [
          {
            transform: `translateY(${forward ? "0.6em" : "-0.6em"})`,
            opacity: 0,
          },
          { transform: "translateY(0)", opacity: 1 },
        ],
        timingFrom(style, "--duration-short", "--ease-smooth"),
      );
    });
  }, [props.text, props.order, motion]);
  return (
    <span
      ref={pill}
      class="date-pill"
      aria-hidden="true"
      style={{
        left: `clamp(${EDGE}, ${String(props.anchor * 100)}%, calc(100% - ${EDGE}))`,
        top: `${String(props.row * 100)}%`,
      }}
    >
      {Array.from(props.text).map((character, index) => (
        // Position is the identity: a changed character is the same slot rolling to a new value.
        <span key={index} data-char="">
          {character}
        </span>
      ))}
    </span>
  );
}
