import { REST_MS } from "../../shared/motion/page/page-settled";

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

/**
 * Shows the page at the place where it was left. What stands above may still take its room just after, and the browser would
 * count that room twice: once in the place and once more by holding on to what is in sight.
 */
export function landAt(place: number): void {
  const { style } = document.documentElement;
  style.setProperty("overflow-anchor", "none");
  window.scrollTo({ top: place, behavior: "instant" });
  setTimeout(() => {
    style.removeProperty("overflow-anchor");
  }, REST_MS);
}

/** What this app writes in an entry of the browser's history, so that going back to it is told from opening a page anew. */
const entryOf = (state: unknown): string | null =>
  typeof state === "object" && state !== null && "entry" in state && typeof state.entry === "string"
    ? state.entry
    : null;

/**
 * Remembers how far down each page was left, for as long as the app is open. Going back or forward in the browser returns
 * to that place, and so does going back to a screen on the way here, with the arrow in the title bar or the navigation. A
 * page opened anew starts at its top.
 */
export function createReadPlaces() {
  const left = new Map<string, number>();
  const stamp = (): string => {
    const known = entryOf(window.history.state);
    if (known !== null) return known;
    const entry = crypto.randomUUID();
    window.history.replaceState({ entry }, "");
    return entry;
  };
  let shown: { readonly entry: string; readonly page: string } | null = null;
  return {
    /** Says which page the app opened with. */
    open(page: string): void {
      shown = { entry: stamp(), page };
    },
    /** To be called when `page` takes the place of the one on screen, before that one goes. Null when it is opened anew. */
    turnTo(page: string, onTheWay: boolean): number | null {
      if (shown !== null) for (const key of [shown.entry, shown.page]) left.set(key, window.scrollY);
      const known = entryOf(window.history.state);
      shown = { entry: stamp(), page };
      return (known === null ? undefined : left.get(known)) ?? (onTheWay ? left.get(page) : undefined) ?? null;
    },
    /** The pages now show something else, so no place in them means anything. */
    forget(): void {
      left.clear();
    },
  };
}
