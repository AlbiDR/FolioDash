import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion } from "../../shared/motion/animate";
import { cueBeforePaint } from "../../shared/ui/change-cue";
import { MASK } from "../privacy/privacy-choice";
import { createVeil } from "../privacy/veil/veil";

interface AnimatedFigureProps {
  readonly text: string;
  readonly class?: string;
  /** What a screen reader says in place of the dash on screen, for a figure that has no value. */
  readonly missing?: string;
}

/**
 * A figure that is exact in every frame it can be read, and shows when it changes: a new value gets a cue, and an amount
 * that is hidden or shown becomes its mask or stands up out of it (veil.ts).
 *
 * It never counts. Its text is the new one in the frame of the change, in the layout and for assistive technology. At
 * rest it is one span holding that text: a statement or the list of months shows hundreds of figures, and more elements for
 * each made them most of the page, which every theme change and every relayout had to restyle.
 *
 * @catalogue Amounts and privacy
 * @instead a figure whose digits are animated by hand
 */
export function AnimatedFigure(props: AnimatedFigureProps): JSX.Element {
  const element = useRef<HTMLSpanElement>(null);
  const { text, missing } = props;
  const masked = text.includes(MASK);
  const shown = useRef({ text, masked });
  const [motion] = useState(() => createMotion());
  const veil = useRef<ReturnType<typeof createVeil> | null>(null);
  // Before the first paint of the change. A privacy change is never cued: it has a way of its own.
  useLayoutEffect(() => {
    const before = shown.current;
    if (element.current === null || before.text === text) return;
    if (before.masked === masked) {
      veil.current?.stop();
      return;
    }
    motion.stop(element.current);
    veil.current ??= createVeil(element.current);
    veil.current.change(masked ? before.text : text, masked);
  }, [text, masked, motion]);
  useLayoutEffect(() => {
    const before = shown.current;
    shown.current = { text, masked };
    if (before.text === text || before.masked || masked || element.current === null) return;
    cueBeforePaint(element.current, motion);
  }, [text, masked, motion]);
  useEffect(() => () => veil.current?.stop(), []);
  return (
    <span
      ref={element}
      class={`animated-figure ${props.class ?? ""}${masked ? " masked" : ""}${missing === undefined ? "" : " missing-value"}`}
      role={masked || missing !== undefined ? "img" : undefined}
      aria-label={masked ? "Amount hidden" : missing}
    >
      {text}
    </span>
  );
}
