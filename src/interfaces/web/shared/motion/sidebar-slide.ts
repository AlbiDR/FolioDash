import { createMotion, timingFrom } from "./animate";
import { prefersReducedMotion } from "./reduced-motion";

/** The sidebar's column of the shell, animated as a registered length (app/styles/shell.css). */
const COLUMN = "--nav-w";

const motion = createMotion();
const endings = new Set<() => void>();
let current: Animation | null = null;

/** Whether the page is laying itself out into the room the sidebar leaves or takes. */
export function isSliding(): boolean {
  return current !== null;
}

/** Calls `listener` each time a slide has ended, and returns the way to stop. */
export function onSlideEnd(listener: () => void): () => void {
  endings.add(listener);
  return () => {
    endings.delete(listener);
  };
}

/**
 * Slides the shell's sidebar column from `from` to `to` pixels on the page time and morph curve. The page is the real
 * layout at every frame, so cards, text and charts are never pictures of a layout that is gone: each card's box grows or
 * shrinks continuously, its content reflows with it, and the charts are drawn at their true width on each frame
 * (use-chart-size.ts). Reduced motion, or an element that cannot animate, changes the layout at once.
 */
export function slideSidebar(shell: HTMLElement, from: number, to: number): void {
  if (prefersReducedMotion()) return;
  // The state is already committed, so until the slide starts its first keyframe is all that holds the old layout.
  // Chromium starts the column's animation with the sidebar's compositor animation and can resolve their start time a
  // fraction of a millisecond after the frame's own time; with no fill the column then applied nothing for that frame,
  // the page was laid out once at the new width and the charts were drawn there (the resize journey's sidebar bounce,
  // 2026-12-10). Filling backwards holds the first keyframe until the start and nothing after the end.
  const timing = {
    ...timingFrom(getComputedStyle(shell), "--time-page", "--ease-morph"),
    fill: "backwards",
  } as const;
  const animation = motion.play(shell, [{ [COLUMN]: `${String(from)}px` }, { [COLUMN]: `${String(to)}px` }], timing);
  current = animation;
  if (animation === null) {
    for (const listener of endings) listener();
    return;
  }
  // The sidebar itself travels with the edge of its column, on the compositor, and fades in or out with it. It holds its
  // last keyframe until the slide has ended: Safari's engine draws one more frame past the end, and without a hold that
  // frame showed the first keyframe again, so an opened sidebar blinked away and a closed one blinked back.
  const nav = shell.querySelector(".main-nav");
  const full = Math.max(from, to);
  if (nav !== null) {
    motion.play(
      nav,
      [from, to].map((width) => ({
        transform: `translateX(${String(width - full)}px)`,
        opacity: width > 0 ? 1 : 0,
      })),
      { ...timing, fill: "both" },
    );
  }
  const end = (): void => {
    // A slide that began meanwhile has replaced this one; it ends the page's slide itself.
    if (current !== animation) return;
    current = null;
    if (nav !== null) motion.stop(nav);
    for (const listener of endings) listener();
  };
  animation.finished.then(end, end);
}
