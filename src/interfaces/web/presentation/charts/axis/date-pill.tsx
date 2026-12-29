import type { JSX } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import type { IsoDate } from "../../../../../core/values/iso-date";
import { LengthStages, fullWords, type StagedWords } from "../../../shared/ui/words/length-stages";
import { ChartDay } from "../inspection/chart-day";
import { useGlide } from "../motion/use-glide";
import "./date-pill.css";

/** Update the safe center boundary only when the rendered content width changes. */
function measurePill(node: HTMLElement): void {
  const half = `${String(Math.ceil(node.getBoundingClientRect().width / 2))}px`;
  if (node.style.getPropertyValue("--date-pill-half") !== half) node.style.setProperty("--date-pill-half", half);
}

/**
 * The date of the observation being inspected, sitting on the time axis under the crosshair. It is laid out on the
 * exact observation: moving to another one glides the drawing across. A day is shown in fixed slots (chart-day.tsx), so
 * the pill keeps one width, and only the part that changed, the day, the month or the year, rolls in from the side the
 * date came from; any other label rolls each character that changed. Reduced motion draws both at once. `anchor` is
 * the observation's share of the width.
 */
export function DatePill(props: {
  readonly text: string;
  /** The calendar day `text` names, when it names one: shown in fixed slots. */
  readonly day?: IsoDate | undefined;
  /** What the observation is, in one length or in several: the pill shows the longest that fits it (LengthStages). */
  readonly detail?: StagedWords | null;
  /** Keep the second line, and a steady width, whether or not this observation has a detail, so moving between kinds
   * of observation never resizes the pill. */
  readonly reserveDetail?: boolean;
  /** Every second line this chart can show. The pill takes the longest one's width once, so reading fast across
   * statements, estimated days, month closes and checkpoints never resizes or re-centres it. */
  readonly details?: readonly StagedWords[] | undefined;
  /** Position along the plot, 0 to 1. */
  readonly anchor: number;
  /** Orders the dates, so a later one rolls in from below. */
  readonly order: number;
}): JSX.Element {
  const pill = useRef<HTMLSpanElement>(null);
  const [motion] = useState(() => createMotion());
  const previous = useRef<{ text: string; order: number; parts: readonly string[] }>({
    text: props.text,
    order: props.order,
    parts: [],
  });
  const detail = props.detail == null ? null : fullWords(props.detail);
  // Measure before painting a changed label; the observer handles viewport or font-size changes.
  useLayoutEffect(() => {
    if (pill.current !== null) measurePill(pill.current);
  }, [props.text, detail]);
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
  /** When each part last changed. */
  const changed = useRef(new WeakMap<Element, number>());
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
    const { text: before, order, parts: partsBefore } = previous.current;
    // A day changes part by part; any other label character by character. Each keeps its own slot, so only what
    // changed moves: a day turning from 9 to 10 no longer shifts, and rolls, every character after it.
    const slots = node === null ? [] : [...node.querySelectorAll<HTMLElement>("[data-part], [data-char]")];
    const parts = slots.map((slot) => slot.textContent);
    previous.current = { text: props.text, order: props.order, parts };
    if (node === null || before === props.text) return;
    const forward = props.order >= order;
    const timing = timingFrom(getComputedStyle(node), "--duration-short", "--ease-smooth");
    const now = performance.now();
    slots.forEach((slot, index) => {
      if (partsBefore[index] === parts[index]) return;
      // A part that changes again while it still rolls in is simply there: rolling it anew each time would keep it unseen.
      const rolling = now - (changed.current.get(slot) ?? Number.NEGATIVE_INFINITY) < timing.duration;
      changed.current.set(slot, now);
      if (rolling) {
        motion.stop(slot);
        return;
      }
      motion.play(
        slot,
        [
          {
            transform: `translateY(${forward ? "0.6em" : "-0.6em"})`,
            opacity: 0,
          },
          { transform: "translateY(0)", opacity: 1 },
        ],
        timing,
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
      }}
    >
      <span class="date-pill-content">
        <span class="date-pill-primary">
          {props.day === undefined ? (
            Array.from(props.text).map((character, index) => (
              // Position is the identity: a changed character is the same slot rolling to a new value.
              <span key={index} data-char="">
                {character}
              </span>
            ))
          ) : (
            <ChartDay day={props.day} month="short" />
          )}
        </span>
        {(detail !== null || props.reserveDetail === true) && (
          <span class="date-pill-detail">
            <LengthStages words={props.detail ?? "\u00a0"} />
            {props.details?.map(fullWords).map((text) => (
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
