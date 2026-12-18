/**
 * Ported from Transitions' error state shake (https://transitions.dev, skills/transitions-dev/12-error-state-shake.md).
 * Transitions.dev License: free use and modification in any project. Copyright (c) 2026 Jakub Antalik / Transitions.dev.
 *
 * Kept: the four legs (right, left, a smaller right, rest) at 80, 80, 60 and 60 ms, each on its own settling ease.
 * Departures, recorded in docs/design/astryx-reference.md: the distances and the length are FolioDash motion tokens, the
 * shared motion primitive restarts it and honours reduced motion, and the error never fades back on a timer, because a
 * wrong amount stays marked until it is corrected.
 */
import { type Motion, timingFrom } from "./animate";

/**
 * Shakes the part of a field that draws its edge, once. It only draws attention: the error is already on screen.
 *
 * @catalogue Motion
 * @instead an error shake made by hand
 */
export function shake(element: Element, motion: Motion): void {
  const style = getComputedStyle(element);
  const far = style.getPropertyValue("--motion-shake").trim();
  const near = style.getPropertyValue("--motion-shake-return").trim();
  const { duration, easing } = timingFrom(style, "--time-shake", "--ease-settle");
  motion.play(
    element,
    [
      { transform: "translateX(0)", offset: 0, easing },
      { transform: `translateX(${far})`, offset: 80 / 280, easing },
      { transform: `translateX(calc(-1 * ${far}))`, offset: 160 / 280, easing },
      { transform: `translateX(${near})`, offset: 220 / 280, easing },
      { transform: "translateX(0)", offset: 1 },
    ],
    { duration, easing: "linear" },
  );
}
