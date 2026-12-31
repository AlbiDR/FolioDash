import { motionMilliseconds } from "../ui/motion-timing";
import { prefersReducedMotion } from "./reduced-motion";

/** How long a motion runs and how it eases, both taken from the motion tokens. */
export interface MotionTiming {
  readonly duration: number;
  readonly easing: string;
  /** How the motion holds its end state, or with `backwards` its first keyframe until it starts. Omitted, it holds
   * neither: the motion ends and the element returns to rest. */
  readonly fill?: FillMode;
  /** How the motion combines with the element's other transforms. Omitted, it replaces them. */
  readonly composite?: CompositeOperation;
}

/** The motion tokens read in the task under way. */
const tokens = new Map<string, string>();

/**
 * A motion token, read from the page once in a task. Each reading makes the browser bring every style and the layout up to
 * date, and one press starts many motions with changes to the page between them. The tokens stand on the root alone, so
 * every element reads the same. A busy machine can run the timer that forgets them much later than the task.
 */
function tokenIn(style: { getPropertyValue(name: string): string }, name: string): string {
  if (typeof CSSStyleDeclaration === "undefined" || !(style instanceof CSSStyleDeclaration))
    return style.getPropertyValue(name);
  const known = tokens.get(name);
  if (known !== undefined) return known;
  const value = style.getPropertyValue(name);
  // Safari can start the app before its stylesheet is there. What is not there yet is not remembered, or the first motion
  // after the stylesheet came would still find it missing.
  if (value.trim() === "") return value;
  if (tokens.size === 0)
    setTimeout(() => {
      tokens.clear();
    });
  tokens.set(name, value);
  return value;
}

/**
 * Reads a motion's timing from a computed style. The defaults are the standard duration and easing; a caller names
 * other tokens only when its motion needs them.
 */
export function timingFrom(
  style: { getPropertyValue(name: string): string },
  durationToken = "--time-layer",
  easingToken = "--ease-state",
): MotionTiming {
  return {
    duration: motionMilliseconds(tokenIn(style, durationToken)),
    // A browser refuses an empty easing with an error that takes the whole page down. Without a stylesheet the duration is
    // zero as well, so the change simply shows at once.
    easing: tokenIn(style, easingToken).trim() || "linear",
  };
}

/** The options a motion passes to the Web Animations API. Only what the caller set is passed. */
function optionsFor(timing: MotionTiming): KeyframeAnimationOptions {
  return {
    duration: timing.duration,
    easing: timing.easing,
    ...(timing.fill === undefined ? {} : { fill: timing.fill }),
    ...(timing.composite === undefined ? {} : { composite: timing.composite }),
  };
}

/**
 * Ends `animation` by the wall clock, at twice its length, if it is still playing then. An animation advances only when
 * the page draws a frame, and a page may draw none for seconds, as a busy or throttled machine does: until then a
 * pending animation shows its first keyframe, so a part carried across a breakpoint would sit drawn where it was. A
 * timer runs without frames. Returns the way to call the deadline off.
 */
export function endBy(animation: Animation, duration: number): () => void {
  const deadline = setTimeout(() => {
    if (animation.playState === "running") animation.finish();
  }, 2 * duration);
  return () => {
    clearTimeout(deadline);
  };
}

/**
 * Calls `done` once `element` has no motion of its own left, asked for the first time after `wait` milliseconds. A busy
 * page can run its timers before it draws the first frame of a motion, so a timer alone would end what nobody has seen
 * yet. A motion that is called off counts as ended. Returns the way to call this off.
 */
export function afterMotion(element: Element, wait: number, done: () => void): () => void {
  let live = true;
  const timer = setTimeout(() => {
    void Promise.allSettled(element.getAnimations().map((animation) => animation.finished)).then(() => {
      if (live) done();
    });
  }, wait);
  return () => {
    live = false;
    clearTimeout(timer);
  };
}

/**
 * Skips `transition` by the wall clock, at twice `longest`, the longest any of its animations runs, if it has not
 * finished by then. A view transition shows its pictures until it ends, and it advances only when the page draws a
 * frame: a page that draws none for seconds would keep showing the old page's picture, at its old size. Skipping it
 * still applies its change. A timer runs without frames.
 */
export function skipBy(transition: ViewTransition, longest: number): void {
  const deadline = setTimeout(() => {
    transition.skipTransition();
  }, 2 * longest);
  const callOff = (): void => {
    clearTimeout(deadline);
  };
  transition.finished.then(callOff, callOff);
}

export interface Motion {
  /**
   * Starts keyframes on an element in place of any motion it already has. Returns the animation, or null when nothing
   * should move: reduced motion is on, or the element cannot animate.
   */
  play(element: Element, frames: Keyframe[], timing: MotionTiming): Animation | null;
  /** Ends the element's motion now. The element stays where it is drawn, which is its rest position once finished. */
  stop(element: Element): void;
}

/**
 * Plays motion on one part of a page, one motion per element, and nothing under reduced motion.
 *
 * The motion of one part of a page. An element keeps at most one motion, so a new one replaces the last and never
 * stacks on it. Reduced motion is read on every call, so a change of preference takes effect at once. Every motion ends
 * by twice its length on the wall clock, whether or not the page drew its frames.
 *
 * @catalogue Motion
 * @instead calling `element.animate` directly
 */
export function createMotion(reduced: () => boolean = prefersReducedMotion): Motion {
  const current = new WeakMap<Element, { readonly animation: Animation; readonly callOff: () => void }>();
  const end = (element: Element): void => {
    const playing = current.get(element);
    playing?.callOff();
    playing?.animation.cancel();
    current.delete(element);
  };
  return {
    play(element, frames, timing) {
      end(element);
      if (reduced() || typeof element.animate !== "function") return null;
      const animation = element.animate(frames, optionsFor(timing));
      current.set(element, { animation, callOff: endBy(animation, timing.duration) });
      return animation;
    },
    stop: end,
  };
}
