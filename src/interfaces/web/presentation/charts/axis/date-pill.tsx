import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { useGlide } from "../motion/use-glide";
import "./date-pill.css";

/** Update the safe center boundary only when the rendered content width changes. */
function measurePill(node: HTMLElement): void {
  const half = `${String(Math.ceil(node.getBoundingClientRect().width / 2))}px`;
  if (node.style.getPropertyValue("--date-pill-half") !== half) node.style.setProperty("--date-pill-half", half);
}

/**
 * The date of the observation being inspected, sitting on the time axis under the crosshair. It is laid out on the
 * exact observation: moving to another one glides the drawing across, and each character that changes rolls in from
 * the side the date came from. Reduced motion draws both at once. `anchor` is the observation's share of the width.
 */
export function DatePill(props: {
  readonly text: string;
  readonly detail?: string | null;
  /** Keep the second line, and a steady width, whether or not this observation has a detail, so moving between kinds
   * of observation never resizes the pill. */
  readonly reserveDetail?: boolean;
  /** Every second line this chart can show. The pill takes the longest one's width once, so reading fast across
   * statements, estimated days, month closes and checkpoints never resizes or re-centres it. */
  readonly details?: readonly string[] | undefined;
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
  // Measure before painting a changed label; the observer handles viewport or font-size changes.
  useLayoutEffect(() => {
    if (pill.current !== null) measurePill(pill.current);
  }, [props.text, props.detail]);
  useLayoutEffect(() => {
    const node = pill.current;
    if (node === null) return;
    const parent = node.parentElement;
    let parentWidth = parent?.clientWidth;
    const observer = new ResizeObserver(() => {
      const width = parent?.clientWidth;
      if (width !== parentWidth) {
        // A running offset used the old plot width: settle before drawing in the resized plot.
        node.getAnimations().forEach((animation) => {
          animation.cancel();
        });
        parentWidth = width;
      }
      measurePill(node);
    });
    observer.observe(node);
    if (parent !== null) observer.observe(parent);
    return () => {
      observer.disconnect();
    };
  }, []);
  useGlide(
    pill,
    (node) => (node instanceof HTMLElement ? { x: node.offsetLeft, y: node.offsetTop } : null),
    (node, next, offset) => {
      const parent = node.parentElement;
      if (parent === null) return offset;
      const half = Math.ceil(node.getBoundingClientRect().width / 2);
      return { x: Math.max(half - next.x, Math.min(parent.clientWidth - half - next.x, offset.x)), y: offset.y };
    },
  );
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
      data-reserve-detail={props.reserveDetail === true}
      style={{
        left: `clamp(var(--date-pill-half), ${String(props.anchor * 100)}%, calc(100% - var(--date-pill-half)))`,
        top: `${String(props.row * 100)}%`,
      }}
    >
      <span class="date-pill-content">
        <span class="date-pill-primary">
          {Array.from(props.text).map((character, index) => (
            // Position is the identity: a changed character is the same slot rolling to a new value.
            <span key={index} data-char="">
              {character}
            </span>
          ))}
        </span>
        {(props.detail != null || props.reserveDetail === true) && (
          <span class="date-pill-detail">
            <span>{props.detail ?? "\u00a0"}</span>
            {props.details?.map((text) => (
              <span key={text} class="date-pill-sizer">
                {text}
              </span>
            ))}
          </span>
        )}
      </span>
    </span>
  );
}
