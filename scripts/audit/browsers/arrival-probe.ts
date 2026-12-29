// What the cross-engine audit asks of a page that is still arriving (cross-engine.ts): did it animate, and has it landed.
// Both answers come from the page itself, because a busy runner outlasts any fixed wait.
import type { Page } from "playwright";
import { WAIT, untilTrue } from "../../lib/audit-timing.ts";
import { MOTION_SETTLED } from "../../lib/demo-page.ts";

/**
 * Installed before the page loads: notes the first real, time-driven animation. It listens for the start instead of
 * looking on every frame, because on a busy machine the first frame callback can run after the whole arrival has played.
 * A scroll-driven animation and one of a millisecond or less do not count.
 */
export const WATCH_ARRIVAL = `window.__sawAnimation = false;
  document.addEventListener("animationstart", (event) => {
    const style = getComputedStyle(event.target, event.pseudoElement || null);
    const at = style.animationName.split(", ").indexOf(event.animationName);
    const nth = (list) => { const all = list.split(", "); return all[Math.max(0, at) % all.length]; };
    if (nth(style.animationTimeline || "auto") === "auto" && parseFloat(nth(style.animationDuration)) > 0.001) window.__sawAnimation = true;
  }, true);`;

/** Whether an animation has started since the page loaded, or starts within the time a slow runner needs. */
export async function sawArrival(page: Page): Promise<boolean> {
  return untilTrue(page, "window.__sawAnimation === true", WAIT.slowStart).then(
    () => true,
    () => false,
  );
}

/** Asked in the page itself, so the frames between the readings are its own. */
const landed = (selector: string): string => `(async () => {
  for (let reading = 0; reading < 2; reading += 1) {
    for (let drawn = 0; drawn < 2; drawn += 1) await new Promise(requestAnimationFrame);
    if (!document.querySelector(${JSON.stringify(selector)}) || !(${MOTION_SETTLED})) return false;
  }
  return true;
})()`;

/**
 * Whether what `selector` names has been drawn and nothing finite is still moving. A position read while a card is
 * still sliding in is wrong by as much as the card has left to travel. A page that was just put together has drawn no
 * frame yet, so nothing moves there either: it is asked after two frames, and twice, on a slow machine as on a fast one.
 */
export async function atRest(page: Page, selector: string): Promise<boolean> {
  return untilTrue(page, landed(selector), WAIT.slowStart).then(
    () => true,
    () => false,
  );
}
