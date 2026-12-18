import type { RefObject } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { prefersReducedMotion } from "../motion/reduced-motion";

/**
 * Moves focus to the start of a step when that step appears, because the button that led there is usually gone and its
 * focus with it. Put the returned ref on the step's heading or frame, with `tabIndex={-1}`.
 *
 * `stage` names what is shown, and `null` means there is nothing to move to. Focus moves once for each new value and
 * never again while it stays, so a person who has gone elsewhere is not pulled back. The page scrolls only when the
 * start of the step is out of view.
 *
 * @catalogue Behaviour
 * @instead calling `.focus()` by hand when a step appears
 */
export function useStageFocus<Target extends HTMLElement>(stage: unknown): RefObject<Target | null> {
  const target = useRef<Target>(null);
  useEffect(() => {
    const node = target.current;
    if (stage === null || node === null) return;
    node.focus({ preventScroll: true });
    const { top } = node.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight * 0.8)
      node.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "instant" : "smooth" });
  }, [stage]);
  return target;
}
