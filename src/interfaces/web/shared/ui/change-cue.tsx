import type { ComponentChildren, JSX, RefObject } from "preact";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";
import { createMotion, type Motion, timingFrom } from "../motion/animate";

/**
 * A short cue when a value shown in place changes, so it never simply swaps (docs/design/polished-by-default.md,
 * phase 6): the element fades up from the update opacity over the state duration. Nothing plays on the first render,
 * under reduced motion, or without the Web Animations API, and the value itself is never delayed. On a surface that a step
 * is moving (shared/motion/step/step-camera.ts) the value comes in with the step and needs no cue of its own.
 */
export function playChangeCue(element: Element, motion: Motion): void {
  if (element.closest("[data-stepping]") !== null) return;
  const style = getComputedStyle(element);
  const from = Number.parseFloat(style.getPropertyValue("--motion-update-opacity"));
  motion.play(
    element,
    [{ opacity: Number.isFinite(from) ? from : 0.65 }, { opacity: 1 }],
    timingFrom(style, "--duration-short", "--ease-smooth"),
  );
}

/**
 * Cues a change before its first paint, or the new value stood there at full strength for a frame, dimmed and came back.
 * It waits for the page's other layout effects, which say whether a step is moving the surface.
 */
export function cueBeforePaint(element: Element, motion: Motion): void {
  queueMicrotask(() => {
    if (element.isConnected) playChangeCue(element, motion);
  });
}

export function useChangeCue(element: RefObject<Element | null>, value: unknown, motion?: Motion): void {
  const player = useMemo(() => motion ?? createMotion(), [motion]);
  const previous = useRef(value);
  useLayoutEffect(() => {
    if (Object.is(previous.current, value)) return;
    previous.current = value;
    if (element.current !== null) cueBeforePaint(element.current, player);
  }, [element, player, value]);
}

/**
 * Wraps content whose meaning changes in place, and cues each change of `value`.
 *
 * @catalogue Motion
 * @instead a value that swaps in place without a cue
 */
export function ChangeCue(props: {
  readonly value: unknown;
  readonly class?: string;
  readonly children: ComponentChildren;
}): JSX.Element {
  const element = useRef<HTMLSpanElement>(null);
  useChangeCue(element, props.value);
  return (
    <span ref={element} class={props.class}>
      {props.children}
    </span>
  );
}
