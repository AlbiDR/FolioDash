import { layoutTop } from "../../../shared/motion/page/layout-top";
import { onReducedMotionChange, prefersReducedMotion } from "../../../shared/motion/reduced-motion";

/** The way before its line over which the bar takes the width of the tabs, and the way before the card's end over which it goes. */
const TRAVEL = 120;
const DEPARTURE = 32;
/** The room around the pinned bar on the surface under the tabs: the same on every side, so one corner follows it. */
const SURFACE_ROOM = 8;

/** The section tabs of the screen the bar stands on, or null on a screen without them. */
function tabsOver(stick: HTMLElement): HTMLElement | null {
  for (let around = stick.parentElement; around !== null; around = around.parentElement) {
    const tabs = around.querySelector<HTMLElement>(":scope > .page-nav");
    if (tabs !== null) return tabs;
  }
  return null;
}

/**
 * The browser pins the bar (`position: sticky`), so it never trails the page: Safari scrolls apart from scripts, and a
 * copy handed over by one stood still for a moment and then jumped. This part only says how wide the pinned bar is, and
 * tells the section bar when to make room for it (`data-share`, `--pinned-share-opacity`). `mark` stands where the bar
 * lies in the card and never sticks. The bar's room is the element around it, with the list it sums up.
 *
 * It pins only over a list long enough that it stays there for at least as long as its way there took.
 */
export function connectPinnedShare(mark: HTMLElement, stick: HTMLElement): () => void {
  const room = stick.parentElement;
  const navigation = tabsOver(stick);
  const screen = navigation?.parentElement ?? null;
  if (room === null || navigation === null || screen === null) return () => undefined;

  const supportsTimeline = CSS.supports(
    "(animation-timeline: --pinned-share-entry) and (animation-range: exit-crossing -120px exit-crossing 0px) and (timeline-scope: --pinned-share-entry)",
  );
  let limits: { start: number; pin: number; end: number; fade: boolean } | null = null;
  let place: "docked" | "arriving" | null = null;
  let opacity = 1;

  const paint = (next: typeof place, alpha: number): void => {
    if (next !== place) {
      place = next;
      stick.toggleAttribute("data-docked", next === "docked");
      if (next === null) navigation.removeAttribute("data-share");
      else navigation.setAttribute("data-share", next);
    }
    if (alpha !== opacity) {
      opacity = alpha;
      for (const part of [navigation, stick]) part.style.setProperty("--pinned-share-opacity", String(alpha));
    }
  };
  // Layout is read only when it changes. A scroll within the pinned interval needs no DOM writes either.
  const followScroll = (): void => {
    if (limits === null) return;
    const position = window.scrollY;
    if (position <= limits.start) paint(null, 1);
    // Past its card's end the browser lets go of the bar, which then moves up over the tabs: it is gone by then.
    else if (position >= limits.end) paint(null, 0);
    else
      paint(
        position >= limits.pin ? "docked" : "arriving",
        limits.fade ? Math.min(1, (limits.end - position) / DEPARTURE) : 1,
      );
  };
  let scale = "";
  const measure = (): void => {
    // Every read of the layout comes first and every write after: a write between two reads makes the browser lay the page
    // out again for the next read, and this runs on every frame of a window resize.
    const style = getComputedStyle(stick);
    const own = stick.offsetWidth;
    const line = Number.parseFloat(style.top);
    const surface = Number.parseFloat(getComputedStyle(navigation, "::before").width);
    if (!Number.isFinite(line) || !Number.isFinite(surface) || own <= 0) {
      limits = null;
      paint(null, 1);
      return;
    }
    const pin = layoutTop(mark) - line;
    const end =
      layoutTop(room) +
      room.offsetHeight -
      Number.parseFloat(getComputedStyle(room).paddingBottom) -
      Number.parseFloat(style.marginBottom) -
      stick.offsetHeight -
      line;
    const next = ((surface - 2 * SURFACE_ROOM) / own).toFixed(5);
    if (next !== scale) {
      scale = next;
      stick.style.setProperty("--pinned-share-scale", next);
    }
    // A short list is over as soon as the bar is pinned over it, and the bar would come and go at once.
    const pins = end - DEPARTURE - pin >= TRAVEL;
    if (pins !== stick.hasAttribute("data-pins")) stick.toggleAttribute("data-pins", pins);
    if (screen.hasAttribute("data-pinned-share-morph") !== (pins && supportsTimeline))
      screen.toggleAttribute("data-pinned-share-morph", pins && supportsTimeline);
    if (!pins) {
      limits = null;
      paint(null, 1);
      return;
    }
    const fade = supportsTimeline && !prefersReducedMotion();
    limits = { start: pin - (fade ? TRAVEL : 0), pin, end, fade };
    followScroll();
  };

  // The observer answers every frame of a resize before it is painted, so the bar never lags its layout. The window's own
  // resize event adds nothing while that goes on; it only catches a change that resized none of the watched elements, once
  // the resizing has stopped. The first measure is the observer's too: it comes once the page is laid out, so opening
  // the page does not lay it out twice.
  let settling = 0;
  const measureWhenStill = (): void => {
    clearTimeout(settling);
    settling = window.setTimeout(measure, 120);
  };
  const observer = new ResizeObserver(measure);
  for (const element of [stick, navigation, room, screen]) observer.observe(element);
  const header = document.querySelector(".topbar");
  if (header !== null) observer.observe(header);
  window.addEventListener("resize", measureWhenStill);
  window.addEventListener("scroll", followScroll, { passive: true });
  const stopListening = onReducedMotionChange(measure);

  return () => {
    observer.disconnect();
    stopListening();
    clearTimeout(settling);
    window.removeEventListener("resize", measureWhenStill);
    window.removeEventListener("scroll", followScroll);
    screen.removeAttribute("data-pinned-share-morph");
    stick.removeAttribute("data-pins");
    paint(null, 1);
  };
}
