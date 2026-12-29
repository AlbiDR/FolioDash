import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { unfoldsIn } from "../ui/use-unfold";
import { createMotion, timingFrom } from "./animate";

interface GlideState {
  readonly motion: ReturnType<typeof createMotion>;
  /** The height the box last rested at, and the one before it. That one counts only in the frames right after a change:
   * past them it is the resting height too, or a key that changes no height would glide from a height long gone. */
  height: number;
  before: number;
  key: string;
  /** The glide running now, if any: a height drawn mid-glide is not a resting height. */
  gliding: Animation | null;
  watching: HTMLElement | null;
  observer: ResizeObserver | null;
}

const marginOf = (node: HTMLElement): number => Number.parseFloat(getComputedStyle(node).marginBlockEnd) || 0;

/**
 * Eases a box from its last height to its new one when `changeKey` changes, so a card that gains or loses rows does not
 * snap and drag what is below it. The resting height is kept by a resize observer, which reports it after the page is
 * laid out: reading it after every render made the browser lay the page out again once per card on every frame of a
 * window resize. Reduced motion, and a box that did not change height, take their place at once. `upTo` is the tallest
 * height, in windows, that still glides: past it the box takes its new height at once, because a page rushing by is worse
 * than a page that is simply there. `clock` names the duration and the easing, for a box that changes together with parts
 * that run on another clock than its own.
 *
 * Owner decision 2026-11-27 (FD-029, phase 6 tail): a card's height may animate here, once, over the medium duration,
 * because no transform can move the content below the card without distorting it.
 *
 * @catalogue Motion
 * @instead a box whose height snaps when rows come and go
 */
export function useHeightGlide(
  box: RefObject<HTMLElement | null>,
  changeKey: string,
  upTo = Infinity,
  clock: readonly [duration?: string, easing?: string] = [],
): void {
  const [state] = useState<GlideState>(() => ({
    motion: createMotion(),
    height: 0,
    before: 0,
    key: changeKey,
    gliding: null,
    watching: null,
    observer: null,
  }));
  useLayoutEffect(
    () => () => {
      state.observer?.disconnect();
      state.observer = null;
      state.watching = null;
    },
    [state],
  );
  useLayoutEffect(() => {
    const node = box.current;
    if (node === null) return;
    if (state.watching !== node && typeof ResizeObserver !== "undefined") {
      state.observer?.disconnect();
      state.observer = new ResizeObserver((entries) => {
        const entry = entries.at(-1);
        if (entry === undefined || state.gliding !== null) return;
        const height = entry.borderBoxSize[0]?.blockSize ?? entry.target.getBoundingClientRect().height;
        if (Math.abs(height - state.height) < 0.5) return;
        state.before = state.height;
        state.height = height;
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            if (state.height === height) state.before = height;
          }),
        );
      });
      state.observer.observe(node);
      state.watching = node;
    }
    const changed = state.key !== changeKey;
    // An unrelated render leaves a glide in progress alone, and the observer keeps the height. The first render has
    // nothing recorded yet, so it reads the box once.
    if (!changed) {
      if (state.height === 0) state.height = node.getBoundingClientRect().height;
      return;
    }
    // The glide still running is part of what is drawn: measure the box at rest, then restart from where it was drawn.
    const drawn = node.getBoundingClientRect().height;
    const held = marginOf(node);
    state.motion.stop(node);
    const eased = held - marginOf(node);
    state.gliding = null;
    const height = node.getBoundingClientRect().height;
    // The observer may have seen the new layout already, in the frame that changed it: the height to glide from is then
    // the one before.
    const previous = Math.abs(state.height - height) < 1 ? state.before : state.height;
    state.before = height;
    state.height = height;
    state.key = changeKey;
    const from = Math.abs(eased) >= 1 ? previous + eased : Math.abs(drawn - height) >= 1 ? drawn : previous;
    if (previous === 0 || Math.abs(from - height) < 1) return;
    if (Math.max(from, height) > upTo * window.innerHeight) return;
    const timing = timingFrom(getComputedStyle(node), ...clock);
    // A row inside it that opens or shuts moves the box by real layout, to a height that is not known yet. The box follows
    // it, and only what came or went beside the row is eased, or two motions would each go to a height of their own.
    if (unfoldsIn(node)) {
      state.motion.play(
        node,
        // style-allow layout-motion: as below, for a box whose height is on its way already
        [{ marginBlockEnd: `${String(from - height)}px` }, { marginBlockEnd: "0px" }],
        { ...timing, composite: "add" },
      );
      return;
    }
    const animation = state.motion.play(
      node,
      // style-allow layout-motion: the box's own height is the change, and nothing cheaper moves what is below it
      [
        { height: `${String(from)}px`, overflow: "clip" },
        { height: `${String(height)}px`, overflow: "clip" },
      ],
      timing,
    );
    if (animation === null) return;
    state.gliding = animation;
    const done = (): void => {
      if (state.gliding === animation) state.gliding = null;
    };
    animation.finished.then(done, done);
  });
}
