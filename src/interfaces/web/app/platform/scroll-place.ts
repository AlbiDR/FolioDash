/**
 * Keeps the browser from moving the page that is still on screen when someone goes back or forward: it put the page being
 * left at the other page's old place, in one frame, before the change began (app.tsx takes every page to its own top). The
 * browser keeps its hand on a reload, which returns to where the page was read, so it is only told once the person acts
 * and it is given the page back when the page goes. Returns the way to stop.
 */
export function keepScrollPlace(): () => void {
  const listening = new AbortController();
  const say = (who: ScrollRestoration) => (): void => {
    if (window.history.scrollRestoration !== who) window.history.scrollRestoration = who;
  };
  for (const acts of ["pointerdown", "keydown", "hashchange"])
    window.addEventListener(acts, say("manual"), { capture: true, passive: true, signal: listening.signal });
  window.addEventListener("pagehide", say("auto"), { signal: listening.signal });
  return () => {
    listening.abort();
    say("auto")();
  };
}
