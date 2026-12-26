import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPageMotion } from "./use-page-motion";

function fixture() {
  const animations: {
    onfinish: (() => void) | null;
    oncancel: (() => void) | null;
    cancel: ReturnType<typeof vi.fn>;
  }[] = [];
  const attributes = new Set<string>();
  const node = {
    inert: false,
    setAttribute: (name: string) => attributes.add(name),
    removeAttribute: (name: string) => attributes.delete(name),
    animate: vi.fn(() => {
      const animation = {
        onfinish: null as (() => void) | null,
        oncancel: null as (() => void) | null,
        cancel: vi.fn(() => undefined),
      };
      animations.push(animation);
      return animation;
    }),
  };
  const media = { matches: false };
  const visibility = { hidden: false };
  vi.stubGlobal("window", { matchMedia: () => media });
  vi.stubGlobal("document", visibility);
  vi.stubGlobal("getComputedStyle", () => ({
    opacity: "0.8",
    transform: "none",
    getPropertyValue: (name: string) =>
      ({
        "--duration-short": ".18s",
        "--duration-medium": ".38s",
        "--motion-nudge": "2px",
        "--ease-standard": "ease-out",
      })[name],
  }));
  const motion = createPageMotion({ current: node as unknown as HTMLElement });
  return { motion, node, media, visibility, animations, attributes };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("keeps the outgoing page inert until exit ends, then commits only the latest destination", () => {
  const { motion, node, animations, attributes } = fixture();
  const first = vi.fn();
  const last = vi.fn();
  motion.change(first);
  motion.change(last);
  expect(first).not.toHaveBeenCalled();
  expect(last).not.toHaveBeenCalled();
  expect(node.inert).toBe(true);
  expect(attributes.has("data-page-exiting")).toBe(true);
  animations[0]?.onfinish?.();
  expect(first).not.toHaveBeenCalled();
  expect(last).toHaveBeenCalledOnce();
  expect(node.inert).toBe(false);
  expect(animations).toHaveLength(1);
  vi.runAllTimers();
  expect(last).toHaveBeenCalledOnce();
});

it("returning to the current route cancels a pending destination and ignores stale callbacks", () => {
  const { motion, node, animations } = fixture();
  const commit = vi.fn();
  motion.change(commit);
  const stale = animations[0]?.onfinish;
  motion.cancel();
  stale?.();
  vi.runAllTimers();
  expect(commit).not.toHaveBeenCalled();
  expect(node.inert).toBe(false);
});

it("settles immediately for privacy and preference changes without letting an old callback navigate again", () => {
  const { motion, node, animations, media } = fixture();
  const commit = vi.fn();
  motion.change(commit);
  const stale = animations[0]?.onfinish;
  media.matches = true;
  motion.finish();
  stale?.();
  expect(commit).toHaveBeenCalledOnce();
  expect(node.inert).toBe(false);
  expect(animations).toHaveLength(1);
});

it("skips motion for reduced motion and background pages", () => {
  const { motion, media, visibility, node } = fixture();
  const commit = vi.fn();
  media.matches = true;
  motion.change(commit);
  media.matches = false;
  visibility.hidden = true;
  motion.change(commit);
  expect(commit).toHaveBeenCalledTimes(2);
  expect(node.animate).not.toHaveBeenCalled();
});

it("recovers if animation events never arrive or the browser rejects animation", () => {
  const { motion, node } = fixture();
  const commit = vi.fn();
  motion.change(commit);
  vi.advanceTimersByTime(280);
  expect(commit).toHaveBeenCalledOnce();
  expect(node.inert).toBe(false);
  node.animate.mockImplementation(() => {
    throw new Error("Animation unavailable");
  });
  motion.change(commit);
  expect(commit).toHaveBeenCalledTimes(2);
  expect(node.inert).toBe(false);
});

it("settles an externally cancelled exit and ignores its stale callback during a new exit", () => {
  const { motion, node, animations } = fixture();
  const first = vi.fn();
  motion.change(first);
  const cancelledExit = animations[0]?.oncancel;
  cancelledExit?.();
  expect(first).toHaveBeenCalledOnce();
  const next = vi.fn();
  motion.change(next);
  cancelledExit?.();
  expect(node.inert).toBe(true);
  expect(next).not.toHaveBeenCalled();
  animations[1]?.onfinish?.();
  expect(next).toHaveBeenCalledOnce();
  expect(node.inert).toBe(false);
  motion.cancel();
});

it("marks a page entered from inside the app before it mounts, with or without the exit", () => {
  const animated = fixture();
  let markedBeforeMount = false;
  animated.motion.change(() => {
    markedBeforeMount = animated.attributes.has("data-arrival");
  });
  expect(animated.attributes.has("data-arrival")).toBe(false);
  animated.animations[0]?.onfinish?.();
  expect(markedBeforeMount).toBe(true);

  const reduced = fixture();
  reduced.media.matches = true;
  let reducedMarked = false;
  reduced.motion.change(() => {
    reducedMarked = reduced.attributes.has("data-arrival");
  });
  expect(reducedMarked).toBe(true);
});

function withViewTransitions() {
  const setup = fixture();
  const updates: (() => void)[] = [];
  const skip = vi.fn();
  Object.assign(setup.visibility, {
    documentElement: { setAttribute: vi.fn(), removeAttribute: vi.fn() },
    querySelector: () => null,
    startViewTransition: (update: () => void) => {
      updates.push(update);
      return {
        finished: new Promise(() => undefined),
        ready: Promise.reject(new Error("skipped")),
        updateCallbackDone: Promise.resolve(),
        skipTransition: skip,
      };
    },
  });
  return { ...setup, updates, skip };
}

it("changes pages inside a view transition, committing only the latest destination once the old page is captured", () => {
  const { motion, node, attributes, updates } = withViewTransitions();
  const first = vi.fn();
  const last = vi.fn(() => {
    expect(attributes.has("data-arrival")).toBe(true);
  });
  motion.change(first);
  motion.change(last);
  expect(updates).toHaveLength(1);
  expect(first).not.toHaveBeenCalled();
  updates[0]?.();
  expect(first).not.toHaveBeenCalled();
  expect(last).toHaveBeenCalledOnce();
  expect(node.animate).not.toHaveBeenCalled();
  expect(node.inert).toBe(false);
});

it("commits at once when forced to finish during a view transition, and the late update does nothing", () => {
  const { motion, updates, skip } = withViewTransitions();
  const commit = vi.fn();
  motion.change(commit);
  motion.finish();
  expect(commit).toHaveBeenCalledOnce();
  expect(skip).toHaveBeenCalled();
  updates[0]?.();
  expect(commit).toHaveBeenCalledOnce();
});

it("skips a page change's view transition by twice its longest animation when the page draws no frame", () => {
  // Release 47796607987: the Safari engine drew no frame for seconds, so a page change's transition stayed active and the
  // old page's picture was measured at its old size. Fake timers stand for the wall clock; no frame is ever run.
  const { motion, skip } = withViewTransitions();
  motion.change(vi.fn());
  vi.advanceTimersByTime(2 * 380 - 1);
  expect(skip).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(skip).toHaveBeenCalledOnce();
});
