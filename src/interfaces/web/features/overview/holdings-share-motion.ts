import { onReducedMotionChange, prefersReducedMotion } from "../../shared/motion/reduced-motion";

const TRAVEL = 120;
const DEPARTURE = 32;

/** Document position before transforms, as used by the source's view timeline. */
function layoutTop(element: HTMLElement): number {
  let top = element.offsetTop;
  for (let parent = element.offsetParent; parent instanceof HTMLElement; parent = parent.offsetParent) {
    top += parent.offsetTop + parent.clientTop;
  }
  return top;
}

/** One scroll position chooses the visible drawing. The view timeline supplies its movement. The
 * navigation is told where the copy is too (`data-share`, `--holdings-share-opacity`), because its surface makes room for it. */
export function connectHoldingsShareMotion(
  source: HTMLDivElement,
  dock: HTMLDivElement,
  navigation: HTMLElement,
): () => void {
  const holdings = source.closest<HTMLElement>(".portfolio-holdings");
  const dashboard = navigation.closest<HTMLElement>(".portfolio-dashboard");
  if (holdings === null || dashboard === null) return () => {};

  const supportsTimeline = CSS.supports(
    "(animation-timeline: --holdings-share-entry) and (animation-range: exit-crossing -120px exit-crossing 0px) and (timeline-scope: --holdings-share-entry)",
  );
  let limits: { start: number; pin: number; end: number; fade: boolean } | null = null;
  let visible = false;
  let docked = false;
  let opacity = 1;

  const paint = (show: boolean, pin: boolean, alpha: number): void => {
    if (show !== visible) {
      visible = show;
      source.toggleAttribute("data-share-relayed", show);
      dock.toggleAttribute("data-visible", show);
    }
    if (pin !== docked) {
      docked = pin;
      dock.toggleAttribute("data-docked", pin);
    }
    const place = pin ? "docked" : "arriving";
    if (!show) navigation.removeAttribute("data-share");
    else if (navigation.getAttribute("data-share") !== place) navigation.setAttribute("data-share", place);
    if (alpha !== opacity) {
      opacity = alpha;
      navigation.style.setProperty("--holdings-share-opacity", String(alpha));
    }
  };
  // Layout is read only when it changes. A scroll within the pinned interval needs no DOM writes either.
  const followScroll = (): void => {
    if (limits === null) return;
    const position = window.scrollY;
    if (position <= limits.start || position >= limits.end) {
      paint(false, false, 1);
      return;
    }
    paint(true, position >= limits.pin, limits.fade ? Math.min(1, (limits.end - position) / DEPARTURE) : 1);
  };
  /** What each custom property was last given: a write of the same value still invalidates every style below `dashboard`. */
  const written = new Map<string, string>();
  const give = (target: HTMLElement, name: string, value: string): void => {
    const key = `${name}@${target === dashboard ? "dashboard" : "dock"}`;
    if (written.get(key) === value) return;
    written.set(key, value);
    target.style.setProperty(name, value);
  };
  const measure = (): void => {
    // Every read of the layout comes first and every write after: a write between two reads makes the browser lay the page
    // out again for the next read, and this runs on every frame of a window resize.
    const style = getComputedStyle(dock);
    const from = source.getBoundingClientRect();
    const bounds = dock.getBoundingClientRect();
    const nav = navigation.getBoundingClientRect();
    const inset = parseFloat(getComputedStyle(navigation).top);
    const dockStart = bounds.top - nav.top + parseFloat(style.paddingTop);
    const left = parseFloat(style.paddingLeft);
    const width = bounds.width - left - parseFloat(style.paddingRight);
    if (!Number.isFinite(inset) || width <= 0 || from.width <= 0) {
      limits = null;
      paint(false, false, 1);
      return;
    }
    const pin = layoutTop(source) - inset - dockStart;
    const end = layoutTop(holdings) + holdings.offsetHeight - inset - (bounds.bottom - nav.top);
    if (supportsTimeline) {
      give(dashboard, "--holdings-share-travel", `${String(TRAVEL)}px`);
      give(dashboard, "--holdings-share-dock-start", `${String(dockStart)}px`);
      give(dock, "--holdings-share-shift", `${String(from.left - bounds.left - left)}px`);
      give(dock, "--holdings-share-scale", String(from.width / width));
      if (!dashboard.hasAttribute("data-holdings-native-morph"))
        dashboard.setAttribute("data-holdings-native-morph", "");
    }
    const fade = supportsTimeline && !prefersReducedMotion();
    limits = { start: pin - (fade ? TRAVEL : 0), pin, end, fade };
    followScroll();
  };

  // The observer answers every frame of a resize before it is painted, so the dock never lags its layout. The window's own
  // resize event adds nothing while that goes on; it only catches a change that resized none of the watched elements, once
  // the resizing has stopped.
  let settling = 0;
  const measureWhenStill = (): void => {
    clearTimeout(settling);
    settling = window.setTimeout(measure, 120);
  };
  const observer = new ResizeObserver(measure);
  for (const element of [source, dock, navigation, holdings, dashboard]) observer.observe(element);
  const header = document.querySelector(".topbar");
  if (header !== null) observer.observe(header);
  window.addEventListener("resize", measureWhenStill);
  window.addEventListener("scroll", followScroll, { passive: true });
  const stopListening = onReducedMotionChange(measure);
  measure();

  return () => {
    observer.disconnect();
    stopListening();
    clearTimeout(settling);
    window.removeEventListener("resize", measureWhenStill);
    window.removeEventListener("scroll", followScroll);
    dashboard.removeAttribute("data-holdings-native-morph");
    dashboard.style.removeProperty("--holdings-share-dock-start");
    dashboard.style.removeProperty("--holdings-share-travel");
    paint(false, false, 1);
  };
}
