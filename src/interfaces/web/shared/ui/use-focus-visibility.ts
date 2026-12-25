import type { RefObject } from "preact";
import { useLayoutEffect } from "preact/hooks";
import { isGlidingTo } from "../hooks/glide-to";

/**
 * Keep keyboard focus clear of sticky chrome, including after zoom and resizing. Only focus the keyboard moved is
 * revealed: what a pointer or a finger focused is already where the reader is looking, and scrolling to centre it made
 * the page jump under a tap on a chart.
 */
export function useFocusVisibility(
  header: RefObject<HTMLElement | null>,
  navigation: RefObject<HTMLElement | null>,
): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.style.getPropertyValue("--header-clearance");
    let frame = 0;
    const stickyHeader = (): HTMLElement | null => {
      const element = header.current;
      return element !== null && getComputedStyle(element).position === "sticky" ? element : null;
    };
    // The section bar (PageNav) pins under the header while its screen scrolls; focus is kept clear of it while pinned, and
    // of its surface, which reaches past it and further still while a second row stands docked under the tabs.
    const pinnedSectionBar = (): number => {
      const bar = document.querySelector(".page-nav");
      if (bar === null) return 0;
      const bounds = bar.getBoundingClientRect();
      const reach = -parseFloat(getComputedStyle(bar, "::before").bottom) || 0;
      return bounds.top <= parseFloat(getComputedStyle(bar).top) + 1 ? bounds.bottom + reach : 0;
    };
    // A write of the value already there still invalidates the style of the whole document, and this runs on every frame of
    // a window resize.
    let written = previous;
    const measure = (): void => {
      const element = stickyHeader();
      const clearance =
        element === null ? 0 : element.getBoundingClientRect().height + parseFloat(getComputedStyle(element).top);
      const value = `${String(Math.ceil(clearance))}px`;
      if (value === written) return;
      written = value;
      root.style.setProperty("--header-clearance", value);
    };
    const revealFocus = (event: FocusEvent): void => {
      const target = event.target;
      if (
        !(target instanceof Element) ||
        target.id === "main-content" ||
        header.current?.contains(target) ||
        navigation.current?.contains(target) ||
        target.classList.contains("skip-link") ||
        !target.matches(":focus-visible")
      )
        return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!target.isConnected || document.activeElement !== target || isGlidingTo(target)) return;
        const bounds = target.getBoundingClientRect();
        const inset = parseFloat(getComputedStyle(root).fontSize) / 2;
        const upper = Math.max(stickyHeader()?.getBoundingClientRect().bottom ?? 0, pinnedSectionBar()) + inset;
        const nav = navigation.current;
        const lower =
          nav !== null && getComputedStyle(nav).position === "fixed"
            ? nav.getBoundingClientRect().top - inset
            : window.innerHeight - inset;
        if (bounds.height === 0) return;
        // The frame of a new step can be taller than the window. Its middle in the middle hid its start, so it is only
        // brought in when its start is out of view, and then by its start.
        const tall = bounds.height > lower - upper;
        if (bounds.top < upper || (tall ? bounds.top : bounds.bottom) > lower)
          target.scrollIntoView({ block: tall ? "start" : "center", inline: "nearest", behavior: "instant" });
      });
    };
    const observer = new ResizeObserver(measure);
    if (header.current !== null) observer.observe(header.current);
    // The pinned section navigation and its scroll timelines need the header inset on their first frame.
    measure();
    window.addEventListener("resize", measure);
    document.addEventListener("focusin", revealFocus);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
      document.removeEventListener("focusin", revealFocus);
      if (previous === "") root.style.removeProperty("--header-clearance");
      else root.style.setProperty("--header-clearance", previous);
    };
  }, [header, navigation]);
}
