import { createMotion, timingFrom } from "./animate";
import { prefersReducedMotion } from "./reduced-motion";

/** The sidebar's column of the shell, animated as a registered length (app/styles/shell.css). */
const COLUMN = "--nav-w";

const motion = createMotion();
const endings = new Set<() => void>();
let current: Animation | null = null;
/** The width of the open column: the longer end of a slide that started at rest. */
let full = 0;

const land = (): void => {
  current = null;
  for (const listener of endings) listener();
};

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

/** The width the sidebar's column is drawn at now, or null where the shell has no column (narrow screens). */
export function columnWidth(shell: HTMLElement): number | null {
  const width = parseFloat(getComputedStyle(shell).gridTemplateColumns);
  return Number.isNaN(width) ? null : width;
}

/**
 * Slides the shell's sidebar column from `from` pixels, the width it was drawn at when it was pressed, to the width its
 * state gives it, on the page time and morph curve. Pressed again midway it goes back from where it is, in the part of
 * the time that way is of the whole. The page is the real layout at every frame, so cards, text and charts are never
 * pictures of a layout that is gone: each card's box grows or shrinks continuously, its content reflows with it, and the
 * charts are drawn at their true width on each frame (use-chart-size.ts). Reduced motion, or an element that cannot
 * animate, changes the layout at once.
 *
 * `navStands`: the sidebar already stands where it ends, as the sheet over the page that is kept open (sidebar-sheet.ts),
 * and only the page makes room.
 */
export function slideSidebar(shell: HTMLElement, from: number, navStands = false): void {
  // A slide that is still running holds the column between two widths; without it the column has the width of its state.
  const nav = shell.querySelector(".main-nav");
  motion.stop(shell);
  if (nav !== null) motion.stop(nav);
  const to = columnWidth(shell);
  if (to === null || Math.abs(from - to) <= 1 || prefersReducedMotion()) {
    if (isSliding()) land();
    return;
  }
  if (!isSliding()) full = Math.max(from, to);
  // The state is already committed, so until the slide starts its first keyframe is all that holds the old layout.
  // Chromium starts the column's animation with the sidebar's compositor animation and can resolve their start time a
  // fraction of a millisecond after the frame's own time; with no fill the column then applied nothing for that frame,
  // the page was laid out once at the new width and the charts were drawn there (the resize journey's sidebar bounce,
  // 2026-12-10). Filling backwards holds the first keyframe until the start and nothing after the end.
  const whole = timingFrom(getComputedStyle(shell), "--time-page", "--ease-morph");
  const timing = {
    ...whole,
    duration: whole.duration * Math.min(1, Math.abs(to - from) / full),
    fill: "backwards",
  } as const;
  const animation = motion.play(shell, [{ [COLUMN]: `${String(from)}px` }, { [COLUMN]: `${String(to)}px` }], timing);
  current = animation;
  if (animation === null) {
    land();
    return;
  }
  // The sidebar itself travels with the edge of its column, on the compositor, and fades in or out with it. It holds its
  // last keyframe until the slide has ended: Safari's engine draws one more frame past the end, and without a hold that
  // frame showed the first keyframe again, so an opened sidebar blinked away and a closed one blinked back.
  if (nav !== null && !navStands) {
    motion.play(
      nav,
      [from, to].map((width) => ({
        transform: `translateX(${String(width - full)}px)`,
        opacity: width / full,
      })),
      { ...timing, fill: "both" },
    );
  }
  const end = (): void => {
    // A slide that began meanwhile has replaced this one; it ends the page's slide itself.
    if (current !== animation) return;
    if (nav !== null) motion.stop(nav);
    land();
  };
  animation.finished.then(end, end);
}
