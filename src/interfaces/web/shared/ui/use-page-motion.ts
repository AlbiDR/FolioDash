import type { RefObject } from "preact";
import { flushSync } from "preact/compat";
import { useEffect, useMemo } from "preact/hooks";
import { createMotion, type Motion, skipBy, timingFrom } from "../motion/animate";
import { onReducedMotionChange, prefersReducedMotion } from "../motion/reduced-motion";
import { openOver, standingBars } from "../motion/page/standing-bars";

/** Set on the root once the new page is there: only the page that is left is a picture (motion/arrival.css). */
const LIVE = "data-page-live";

/**
 * Interruptible controller shared by the hook and deterministic lifecycle checks. The motion of the page goes through
 * the shared motion instance. The controller keeps the handlers that decide when a page commits, and clears them before
 * it stops a motion, so a stop never runs a callback that is waiting for a cancel.
 */
export function createPageMotion(page: RefObject<HTMLElement | null>, motion: Motion = createMotion()) {
  // A page reached from inside the app arrives as one quicker gesture than a cold open (FD-029, decision 2). The mark
  // is styling state read by the arrival stylesheets, set before the new page mounts and kept for later arrivals.
  const markEntered = (): void => {
    page.current?.setAttribute("data-arrival", "entered");
  };
  let transitioning: ViewTransition | null = null;
  let animation: Animation | null = null;
  let animated: HTMLElement | null = null;
  let pending: (() => void) | null = null;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let generation = 0;
  let alreadyShown = false;
  const stop = (): void => {
    generation++;
    clearTimeout(timeout);
    if (animation !== null) {
      animation.onfinish = null;
      animation.oncancel = null;
    }
    if (animated !== null) motion.stop(animated);
    animation = null;
    animated = null;
    if (page.current !== null) {
      page.current.inert = false;
      page.current.removeAttribute("data-page-exiting");
    }
  };
  const finish = (): void => {
    const commit = pending;
    pending = null;
    stop();
    if (commit !== null) {
      markEntered();
      flushSync(commit);
    }
    // A forced finish commits here and now; a view transition still waiting for its update has nothing left to do.
    transitioning?.skipTransition();
  };
  const change = (commit: () => void): void => {
    // The latest destination replaces the pending destination, never mounts an intermediate screen.
    if (pending !== null) {
      pending = commit;
      return;
    }
    const element = page.current;
    const shown = alreadyShown;
    alreadyShown = false;
    if (
      element === null ||
      typeof element.animate !== "function" ||
      prefersReducedMotion() ||
      document.hidden ||
      shown
    ) {
      stop();
      markEntered();
      flushSync(commit);
      return;
    }
    // Where the browser has same-document view transitions, the page that is left fades as one picture (FD-029, decision
    // 3); the latest destination is committed once that picture is taken. From then on the page, its header and its
    // navigation are live under it, so a press is answered at any moment of the change.
    if (typeof document.startViewTransition === "function") {
      stop();
      pending = commit;
      const longest = longestPageChange(element);
      const root = document.documentElement;
      // A change still being drawn gives way, and the page it brought in is what this one takes its picture of.
      root.removeAttribute(LIVE);
      const bars = standingBars();
      try {
        const transition = document.startViewTransition(() => {
          // One that was called off before its picture was taken leaves the page to the change that came after it.
          if (transitioning !== transition) return;
          root.setAttribute(LIVE, "");
          const latest = pending;
          pending = null;
          if (latest !== null) {
            markEntered();
            flushSync(latest);
          }
        });
        transitioning = transition;
        skipBy(transition, longest);
        // A transition skipped by a forced finish or replaced by a newer navigation rejects these; that is expected.
        transition.ready
          .then(() => {
            openOver(bars, transition.finished);
          })
          .catch(() => undefined);
        transition.updateCallbackDone.catch(() => undefined);
        void transition.finished.finally(() => {
          if (transitioning !== transition) return;
          transitioning = null;
          root.removeAttribute(LIVE);
        });
      } catch {
        finish();
      }
      return;
    }
    const current = getComputedStyle(element);
    const opacity = current.opacity;
    const transform = current.transform;
    const timing = timingFrom(current, "--duration-short");
    const nudge = current.getPropertyValue("--motion-nudge").trim();
    stop();
    pending = commit;
    element.inert = true;
    element.setAttribute("data-page-exiting", "true");
    const request = generation;
    const settle = (): void => {
      if (request === generation) finish();
    };
    try {
      const exit = motion.play(
        element,
        [
          { opacity, transform },
          { opacity: 0, transform: `translateY(calc(-1 * ${nudge}))` },
        ],
        { ...timing, fill: "forwards" },
      );
      if (exit === null) {
        finish();
        return;
      }
      animation = exit;
      animated = element;
      exit.onfinish = settle;
      // Backgrounding or an externally cancelled animation must never strand an inert page.
      exit.oncancel = settle;
      timeout = setTimeout(settle, timing.duration + 100);
    } catch {
      finish();
    }
  };
  return {
    change,
    finish,
    /**
     * Says whether the browser itself has just moved to the page that comes next, as Safari does under a swipe back or
     * forward. That page is then simply there: the same change is not played twice (UXC-19).
     */
    browserShowed: (it: boolean): void => {
      alreadyShown = it;
    },
    cancel: (): void => {
      pending = null;
      transitioning?.skipTransition();
      stop();
    },
  };
}

/** The browser's own cross-fade of the page's picture, which a page change leaves as it is. */
const ROOT_FADE = 250;

/** The longest a page change's view transition runs: the page title's morph or the browser's cross-fade (arrival.css). */
function longestPageChange(element: Element): number {
  return Math.max(ROOT_FADE, timingFrom(getComputedStyle(element)).duration);
}

/** One live page at a time: change pages inside a view transition, or finish the exit before replacing it, and coalesce
 * rapid destinations. */
export function usePageMotion(page: RefObject<HTMLElement | null>) {
  const motion = useMemo(() => createPageMotion(page), [page]);
  useEffect(() => {
    const settle = (): void => {
      if (prefersReducedMotion() || document.hidden) motion.finish();
    };
    const stopListening = onReducedMotionChange(settle);
    document.addEventListener("visibilitychange", settle);
    // It comes before the change of address that changes the page.
    const moved = (event: PopStateEvent): void => {
      motion.browserShowed(event.hasUAVisualTransition);
    };
    window.addEventListener("popstate", moved);
    return () => {
      window.removeEventListener("popstate", moved);
      stopListening();
      document.removeEventListener("visibilitychange", settle);
      motion.cancel();
    };
  }, [motion]);
  return motion;
}
