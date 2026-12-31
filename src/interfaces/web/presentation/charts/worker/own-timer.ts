/** The most pictures a second any of the owner's screens shows. */
const PICTURES = 120;

/**
 * Draws again and again on a timer of the worker's own, until `draw` says it is done.
 *
 * DO NOT put this on a shared timer, a shared scheduler or `requestAnimationFrame`, and do not move it to the page. It looks
 * like a waste and is the whole point: Safari holds the page, and the worker's own `requestAnimationFrame`, to 60 pictures a
 * second on a screen of 120. Only a canvas handed to a worker and drawn on a timer of its own shows all 120. Each chart has a worker and a timer of its own too:
 * with one for all, charts that move together wait for each other and drop to 60. Filmed on
 * 2026-12-31 (docs/design/motion-layer.md, "120 pictures a second in Safari"); own-timer.test.ts guards it.
 * Neither this timer nor that test is changed without the owner's yes (AGENTS.md; ui-system.md, UI-62).
 */
export function onOwnTimer(draw: () => boolean): () => void {
  const each = 1000 / PICTURES;
  let next = performance.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const turn = (): void => {
    if (!draw()) return;
    next += each;
    const wait = next - performance.now();
    // A picture that took too long is not made up for: the next one is drawn for where the change is by then.
    if (wait < 0) next = performance.now();
    timer = setTimeout(turn, Math.max(0, wait));
  };
  turn();
  return () => {
    clearTimeout(timer);
  };
}
