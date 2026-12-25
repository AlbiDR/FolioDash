import { useEffect } from "preact/hooks";
import { endBy, timingFrom } from "../motion/animate";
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

/** Marks a disclosure whose height the fallback below is animating (layers.css turns its content's entrance off). */
const HEIGHT_MOTION = "data-height-motion";

/** The height-motion fallback running on a disclosure, in an engine that cannot animate to an automatic height, and the
 * fades of its content. */
const heightMotions = new WeakMap<HTMLDetailsElement, readonly Animation[]>();

/**
 * The disclosure's height when closed, measured, not worked out from its summary: closed for the reading and opened
 * again before anything is drawn. Worked out from the summary's box it was two pixels off in Safari, and the card
 * dropped back by them as the close ended.
 */
function closedHeight(details: HTMLDetailsElement): number {
  details.open = false;
  const height = details.getBoundingClientRect().height;
  details.open = true;
  return height;
}

/**
 * Opens or closes a disclosure by animating its own height, for an engine without `interpolate-size` (Safari 27.3 and
 * Firefox, 2026-12-13), where the content box cannot transition to its automatic height and every disclosure opened
 * and closed in one frame. Same tokens as the native transition (the morph role over the page time). A click while it
 * runs turns it round from the height it is drawn at; a close keeps the disclosure open, marked, until it ends.
 */
function moveHeight(details: HTMLDetailsElement, summary: Element, opening: boolean): void {
  const from = details.getBoundingClientRect().height;
  // The content's own fade is read where it is drawn, so a turn back fades from there too.
  const content = [...details.children].filter((child) => child !== summary);
  const shown = content.map((child) => Number(getComputedStyle(child).opacity));
  for (const motion of heightMotions.get(details) ?? []) motion.cancel();
  // Only the height and a fade move, as with the native transition: the content's blurred, sliding entrance on top of
  // the height (2026-12-13, the maintainer's Safari) repainted a blur over the whole panel on every frame.
  details.setAttribute(HEIGHT_MOTION, "");
  if (opening) {
    details.removeAttribute(CLOSING);
    details.open = true;
  } else {
    details.setAttribute(CLOSING, "");
  }
  const to = opening ? details.getBoundingClientRect().height : closedHeight(details);
  const timing = timingFrom(getComputedStyle(details), "--time-page", "--ease-morph");
  const motion = details.animate(
    // style-allow layout-motion: one element's own height, where the native transition to an automatic height is missing
    [
      { height: `${String(from)}px`, overflow: "clip" },
      { height: `${String(to)}px`, overflow: "clip" },
    ],
    // Held at its end until the disclosure is closed, then released, so the open height never shows for a frame.
    { duration: timing.duration, easing: timing.easing, fill: "forwards" },
  );
  const fade = timingFrom(getComputedStyle(details), "--duration-feedback", "--ease-standard");
  const fades = content.map((child, index) =>
    child.animate([{ opacity: shown[index] ?? 1 }, { opacity: opening ? 1 : 0 }], {
      duration: fade.duration,
      easing: fade.easing,
      fill: "forwards",
    }),
  );
  const motions = [motion, ...fades];
  heightMotions.set(details, motions);
  const callOff = endBy(motion, timing.duration);
  motion.finished.then(() => {
    callOff();
    if (heightMotions.get(details) !== motions) return;
    heightMotions.delete(details);
    // The mark stays while the disclosure is open: without it the content's entrance (layers.css) would start now, on
    // content already shown, and drop it 4px with a blur and a fade from nothing as it settled.
    if (!opening) {
      finishClose(details);
      details.removeAttribute(HEIGHT_MOTION);
    }
    for (const each of motions) each.cancel();
  }, callOff);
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
 * during the close opens it again from where it is. An engine that cannot animate to an automatic height (Safari 27.3,
 * Firefox) opens and closes by an animation of the disclosure's own height instead (`moveHeight`). Reduced motion opens
 * and closes at once.
 */
export function useDisclosureClose(): void {
  useEffect(() => {
    const onClick = (event: MouseEvent): void => {
      if (event.defaultPrevented || !(event.target instanceof Element)) return;
      const summary = event.target.closest("summary");
      if (summary === null || event.target.closest(OWN_ACTION)?.closest("summary") === summary) return;
      const details = summary.parentElement;
      if (!(details instanceof HTMLDetailsElement) || details.querySelector(":scope > summary") !== summary) return;
      if (prefersReducedMotion()) {
        // Native and at once; a motion still running from before reduced motion was turned on ends where it is.
        for (const motion of heightMotions.get(details) ?? []) motion.finish();
        return;
      }
      if (!CSS.supports("interpolate-size: allow-keywords")) {
        event.preventDefault();
        moveHeight(details, summary, !details.open || details.hasAttribute(CLOSING));
        return;
      }
      if (details.hasAttribute(CLOSING)) {
        event.preventDefault();
        reopen(details);
        return;
      }
      if (!details.open) return;
      event.preventDefault();
      startClose(details, summary);
    };
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("click", onClick);
    };
  }, []);
}
