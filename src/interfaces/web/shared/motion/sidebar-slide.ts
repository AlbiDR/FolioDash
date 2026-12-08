import { createMotion, timingFrom } from "./animate";
import { prefersReducedMotion } from "./reduced-motion";

/** The sidebar's column of the shell, animated as a registered length (app/styles/shell.css). */
const COLUMN = "--nav-w";

const motion = createMotion();
const endings = new Set<() => void>();
const startings = new Set<() => void>();
let current: Animation | null = null;

/** Whether the page is laying itself out into the room the sidebar leaves or takes. */
export function isSliding(): boolean {
  return current !== null;
}

/**
 * Calls `listener` just before a slide starts, while the page is still laid out as it will end: a chart reads its final
 * width and height there, and spreads the change over the slide. It is not called when the layout changes at once.
 */
export function onSlideStart(listener: () => void): () => void {
  startings.add(listener);
  return () => {
    startings.delete(listener);
  };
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
  for (const listener of startings) listener();
  const timing = timingFrom(getComputedStyle(shell), "--time-page", "--ease-morph");
  const animation = motion.play(shell, [{ [COLUMN]: `${String(from)}px` }, { [COLUMN]: `${String(to)}px` }], timing);
  current = animation;
  if (animation === null) {
    for (const listener of endings) listener();
    return;
  }
  // The sidebar itself travels with the edge of its column, on the compositor, and fades in or out with it.
  const nav = shell.querySelector(".main-nav");
  const full = Math.max(from, to);
  if (nav !== null) {
    motion.play(
      nav,
      [from, to].map((width) => ({
        transform: `translateX(${String(width - full)}px)`,
        opacity: width > 0 ? 1 : 0,
      })),
      timing,
    );
  }
  const end = (): void => {
    // A slide that began meanwhile has replaced this one; it ends the page's slide itself.
    if (current !== animation) return;
    current = null;
    for (const listener of endings) listener();
  };
  animation.finished.then(end, end);
}
