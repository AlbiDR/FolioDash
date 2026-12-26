import { prefersReducedMotion } from "../motion/reduced-motion";

let goal: Element | null = null;

/**
 * Takes the page to the start of `target` in one glide; reduced motion takes it there at once. Whoever moves focus to
 * the target as well calls both in the same task. The rule that keeps keyboard focus in sight then leaves it alone: it
 * would see a target that is still out of view and jump to it, which ended the glide and put it in the middle.
 *
 * @catalogue Behaviour
 * @instead `scrollIntoView` with `behavior: "smooth"`
 */
export function glideTo(target: Element): void {
  goal = target;
  // WebKit moves the page along with what it last held in place until something scrolls, even once `overflow-anchor` is
  // off. On a busy machine a room opening above then ended the glide before its first step. A scroll to where the page
  // already is makes it let go, and draws nothing.
  window.scrollTo({ top: window.scrollY, behavior: "instant" });
  target.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "instant" : "smooth" });
  // Focus is looked at in the next frame, so the frame after it is the end of this.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (goal === target) goal = null;
    });
  });
}

/** Whether the page has just set off for `element`, or for the part that holds it. */
export function isGlidingTo(element: Element): boolean {
  return goal?.contains(element) === true;
}
