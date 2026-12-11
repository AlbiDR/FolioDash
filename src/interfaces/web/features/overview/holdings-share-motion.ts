import { REDUCED_MOTION_QUERY } from "../../shared/motion/reduced-motion";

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

/** One scroll position chooses the visible drawing. The view timeline supplies its movement and the surface reveal. */
export function connectHoldingsShareMotion(
  source: HTMLDivElement,
  dock: HTMLDivElement,
  navigation: HTMLElement,
): () => void {
  const holdings = source.closest<HTMLElement>(".portfolio-holdings");
  const dashboard = navigation.closest<HTMLElement>(".portfolio-dashboard");
  if (holdings === null || dashboard === null) return () => {};

  const preference = window.matchMedia(REDUCED_MOTION_QUERY);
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
    if (alpha !== opacity) {
      opacity = alpha;
      dock.style.setProperty("--holdings-share-opacity", String(alpha));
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
  const measure = (): void => {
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
    if (supportsTimeline) {
      dashboard.style.setProperty("--holdings-share-travel", `${String(TRAVEL)}px`);
      dashboard.style.setProperty("--holdings-share-dock-start", `${String(dockStart)}px`);
      dock.style.setProperty("--holdings-share-shift", `${String(from.left - bounds.left - left)}px`);
      dock.style.setProperty("--holdings-share-scale", String(from.width / width));
      dashboard.setAttribute("data-holdings-native-morph", "");
    }
    const pin = layoutTop(source) - inset - dockStart;
    const end = layoutTop(holdings) + holdings.offsetHeight - inset - (bounds.bottom - nav.top);
    const fade = supportsTimeline && !preference.matches;
    limits = { start: pin - (fade ? TRAVEL : 0), pin, end, fade };
    followScroll();
  };

  const observer = new ResizeObserver(measure);
  for (const element of [source, dock, navigation, holdings, dashboard]) observer.observe(element);
  const header = document.querySelector(".topbar");
  if (header !== null) observer.observe(header);
  window.addEventListener("resize", measure);
  window.addEventListener("scroll", followScroll, { passive: true });
  preference.addEventListener("change", measure);
  measure();

  return () => {
    observer.disconnect();
    preference.removeEventListener("change", measure);
    window.removeEventListener("resize", measure);
    window.removeEventListener("scroll", followScroll);
    dashboard.removeAttribute("data-holdings-native-morph");
    dashboard.style.removeProperty("--holdings-share-dock-start");
    dashboard.style.removeProperty("--holdings-share-travel");
    paint(false, false, 1);
  };
}
