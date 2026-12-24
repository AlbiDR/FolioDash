// What the choreography audit reads from a page whose animation clock is frozen (choreography.ts): a string that runs in
// the page. It stands apart from the audit so its tests can run it (tests/scripts/audit/choreography-measure.test.ts).
import { TIME_DRIVEN_MOTION } from "../lib/demo-page.ts";
import type { Choreography } from "./choreography-policy.ts";

export type Measured = Choreography & { readonly names: readonly string[]; readonly countUps: number };

// Every visible animation the arrival started, frozen at its first frame. A count-up runs on its own clock with no target; it is
// found through the attribute it sets while counting and reported apart, because it starts only for figures in view.
export const MEASURE = `(() => {
  const names = new Set(); const targets = new Set(); const items = []; let settle = 0; let loops = 0;
  const timed = new Set(${TIME_DRIVEN_MOTION});
  for (const animation of document.getAnimations()) {
    const t = animation.effect?.target;
    // Motion nobody can see, such as a heading inside a closed disclosure, is not part of the arrival; counting it would
    // also make the measure depend on when lazily loaded content happens to mount.
    if (t && !t.checkVisibility()) continue;
    // The outgoing page's exit runs in the view transition's pseudo-elements. It is not part of the arrival (see the header),
    // yet on a slow runner the previous navigation's transition can still be running when the arrival is measured.
    if (String(animation.effect?.pseudoElement ?? '').startsWith('::view-transition')) continue;
    items.push((animation.animationName ?? animation.transitionProperty ?? 'script') + '@' + (t ? t.tagName.toLowerCase() + '.' + String(t.getAttribute('class') ?? '').split(' ').slice(0, 2).join('.') : '?') + (animation.effect?.pseudoElement ?? ''));
    names.add(animation instanceof CSSAnimation ? animation.animationName
      : animation instanceof CSSTransition ? 'transition ' + animation.transitionProperty : 'script');
    if (animation.effect?.target) targets.add(animation.effect.target);
    // A scroll-driven animation ends at a scroll position, so its end is a percentage and says nothing about the time.
    if (!timed.has(animation)) continue;
    // A time that cannot be read makes the whole time NaN, which reaches the audit as null and fails it: never as zero.
    const end = animation.effect?.getComputedTiming().endTime;
    if (end === Infinity) loops++; else settle = Math.max(settle, typeof end === 'number' ? end : NaN);
  }
  const countUps = document.querySelectorAll('[data-counting]').length;
  return { kinds: names.size, elements: targets.size, settle: Math.round(settle), loops, countUps, names: [...names].sort(), items: items.sort() };
})()`;
