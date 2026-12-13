import { useEffect } from "preact/hooks";
import { prefersReducedMotion } from "../motion/reduced-motion";

/** Marks a disclosure that is still open while its content animates shut (layers.css). */
const CLOSING = "data-closing";
/** How long past its own transition a close may take before it is finished without its content being seen to close. */
const CLOSE_GRACE_MS = 120;

/** Content of a summary that acts by itself, so a click on it does not toggle the disclosure. */
const OWN_ACTION = "a, button, input, select, textarea, label";

const pending = new WeakMap<HTMLDetailsElement, () => void>();

function longestTransitionMs(details: HTMLDetailsElement): number {
  const durations = getComputedStyle(details, "::details-content").transitionDuration.split(",");
  return Math.max(
    0,
    ...durations.map((duration) => parseFloat(duration) * (duration.trim().endsWith("ms") ? 1 : 1000)),
  );
}

function finishClose(details: HTMLDetailsElement): void {
  pending.get(details)?.();
  // Closed first and the mark removed after: the closed rule holds the same zero height the mark did, so nothing moves.
  details.open = false;
  details.removeAttribute(CLOSING);
}

/** How far the content still is from closed: the disclosure's box below its summary, less its own bottom edge. */
function contentLeft(details: HTMLDetailsElement, summary: Element): number {
  const style = getComputedStyle(details);
  return (
    details.getBoundingClientRect().bottom -
    summary.getBoundingClientRect().bottom -
    parseFloat(style.borderBottomWidth) -
    parseFloat(style.paddingBottom)
  );
}

function startClose(details: HTMLDetailsElement, summary: Element): void {
  details.setAttribute(CLOSING, "");
  // Neither engine dispatches the end of a transition on ::details-content or lists it among the element's animations,
  // so the close watches the content itself and ends on the frame it reaches nothing. Waiting on a timer instead left
  // the shrunk panel standing still for its grace period and then closing with a jump.
  let frame = requestAnimationFrame(function watch() {
    if (contentLeft(details, summary) <= 0.5) finishClose(details);
    else frame = requestAnimationFrame(watch);
  });
  const timer = window.setTimeout(
    () => {
      finishClose(details);
    },
    longestTransitionMs(details) + CLOSE_GRACE_MS,
  );
  pending.set(details, () => {
    cancelAnimationFrame(frame);
    window.clearTimeout(timer);
    pending.delete(details);
  });
}

function reopen(details: HTMLDetailsElement): void {
  pending.get(details)?.();
  // Still open: removing the mark sends the content back to its full height from wherever the close had reached.
  details.removeAttribute(CLOSING);
}

/**
 * Disclosures close as they open, with their content's height animated. WebKit gives a closed disclosure's content no
 * room while it animates shut, so the panel and everything below it dropped at once; a closing disclosure therefore
 * stays open, marked, while its content shrinks to nothing (layers.css), and closes when that ends. A second click
 * during the close opens it again from where it is. Reduced motion, and an engine that cannot animate to an automatic
 * height, close at once as before.
 */
export function useDisclosureClose(): void {
  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const summary = event.target.closest("summary");
      if (summary === null || event.target.closest(OWN_ACTION)?.closest("summary") === summary) return;
      const details = summary.parentElement;
      if (!(details instanceof HTMLDetailsElement) || details.querySelector(":scope > summary") !== summary) return;
      if (details.hasAttribute(CLOSING)) {
        event.preventDefault();
        reopen(details);
        return;
      }
      if (!details.open || prefersReducedMotion() || !CSS.supports("interpolate-size: allow-keywords")) return;
      event.preventDefault();
      startClose(details, summary);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
    };
  }, []);
}
