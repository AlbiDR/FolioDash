import { createMotion } from "./animate";
import { endLayoutHold, holdLayout, isLayoutHeld } from "./layout-hold";
import { prefersReducedMotion } from "./reduced-motion";
import { motionMilliseconds } from "../ui/motion-timing";

/** Where a card is laid out, without any transform it is drawn with. */
export interface LaidOut {
  readonly left: number;
  readonly top: number;
}

/**
 * How far a card jumped between two drawn frames when its arrangement changed, or null when it only glided. While the
 * page widens or narrows the cards slide sideways a little each frame and move down or up as text rewraps; a grid that
 * changes its number of columns at a breakpoint moves a card much further in one frame than either.
 */
export function arrangementJump(before: LaidOut, after: LaidOut): { readonly x: number; readonly y: number } | null {
  const x = after.left - before.left;
  const y = after.top - before.top;
  return Math.abs(y) > 24 || Math.abs(x) > 64 ? { x, y } : null;
}

const motion = createMotion();

function laidOut(card: HTMLElement): LaidOut {
  let left = 0;
  let top = 0;
  for (let node: HTMLElement | null = card; node !== null; node = node.offsetParent as HTMLElement | null) {
    left += node.offsetLeft;
    top += node.offsetTop;
  }
  return { left, top };
}

/**
 * Commits a change that makes the page a different width, such as the sidebar opening or closing, so that it glides
 * instead of jumping. The shell's CSS glides the column, the sidebar's slide and its fade (shared/ui/motion/arrival.css);
 * charts hold their drawing until the width arrives (layout-hold.ts); and a card that a dashboard grid moves to another
 * row or column on the way is carried from where it was to where it now sits, instead of appearing there. Reduced
 * motion changes everything at once.
 */
export function glideLayout(commit: () => void): void {
  if (prefersReducedMotion() || document.hidden) {
    commit();
    return;
  }
  const style = getComputedStyle(document.documentElement);
  const layer = motionMilliseconds(style.getPropertyValue("--time-layer"));
  const easing = style.getPropertyValue("--ease-settle").trim();
  holdLayout(layer * 2 + 200);
  // The width has arrived when the shell's column stops moving; the timer only covers a missed event.
  const shell = document.querySelector(".shell");
  const arrived = (event: Event): void => {
    if (shell === null || event.target !== shell) return;
    shell.removeEventListener("transitionend", arrived);
    endLayoutHold();
  };
  shell?.addEventListener("transitionend", arrived);

  const cards = [...document.querySelectorAll<HTMLElement>("main .dash > *")];
  const places = new Map(cards.map((card) => [card, laidOut(card)]));
  commit();
  const follow = (): void => {
    const jumped: { readonly card: HTMLElement; readonly x: number; readonly y: number }[] = [];
    for (const card of cards) {
      const before = places.get(card);
      if (before === undefined || !card.isConnected) continue;
      const now = laidOut(card);
      places.set(card, now);
      const jump = arrangementJump(before, now);
      if (jump !== null) jumped.push({ card, ...jump });
    }
    for (const { card, x, y } of jumped) {
      // A card inside one that jumped travels with it.
      if (jumped.some((other) => other.card !== card && other.card.contains(card))) continue;
      motion.play(card, [{ transform: `translate(${String(-x)}px, ${String(-y)}px)` }, { transform: "none" }], {
        duration: layer,
        easing,
      });
    }
    if (isLayoutHeld()) requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
}
