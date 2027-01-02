import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../shared/motion/animate";

/** How long the pointer rests at the edge before the sidebar comes, so passing by opens nothing. */
const REST_MS = 120;
/** How long it may be away from the sidebar before that goes, so a slip over its edge costs nothing. */
const GRACE_MS = 320;
/** Farther from the edge than this, in pixels, the pointer has left it. */
const EDGE = 20;

/**
 * The hidden sidebar as a sheet over the page: it slides in when a mouse rests at the edge it left by, and out again when
 * the mouse has left it, on Escape and on a press beside it. The page under it does not move. A finger has no such edge,
 * where a swipe goes back, and the keyboard has the toggle in the top bar.
 */
export function useSidebarSheet(
  navigation: RefObject<HTMLElement | null>,
  edge: RefObject<HTMLElement | null>,
  hidden: boolean,
): boolean {
  const [out, setOut] = useState(false);
  const [motion] = useState(createMotion);
  const over = hidden && out;
  const last = useRef(over);
  const nav = navigation.current;
  // Read while rendering: the sidebar is still drawn where it was.
  const style = last.current === over || nav === null ? null : getComputedStyle(nav);
  const drawn = style && { transform: style.transform, opacity: style.opacity };

  useLayoutEffect(() => {
    last.current = over;
    if (nav === null || drawn === null) return;
    motion.stop(nav);
    // Kept open or shown by the toggle, it goes on as the page's own (sidebar-slide.ts).
    if (!hidden) return;
    const { transform, opacity } = getComputedStyle(nav);
    const timing = timingFrom(getComputedStyle(nav), over ? "--time-layer" : "--time-exit", "--ease-settle");
    motion.play(nav, [drawn, { transform, opacity }], { ...timing, fill: "both" })?.finished.then(
      () => {
        motion.stop(nav);
      },
      () => undefined,
    );
  }, [over]);

  useEffect(() => {
    const sheet = navigation.current;
    const strip = edge.current;
    if (!hidden || sheet === null || strip === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // Sent away with Escape, it waits until the pointer has left the edge.
    let sentAway = false;
    const turn = (next: boolean, after: number): void => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        setOut(next);
      }, after);
    };
    const wait = (): void => {
      clearTimeout(timer);
    };
    const listening = new AbortController();
    const on = (
      target: HTMLElement | Window,
      type: string,
      act: (event: PointerEvent & KeyboardEvent) => void,
    ): void => {
      target.addEventListener(type, act as (event: Event) => void, { signal: listening.signal, capture: true });
    };
    on(strip, "pointerenter", ({ pointerType }) => {
      if (pointerType === "mouse" && !sentAway) turn(true, REST_MS);
    });
    on(strip, "pointerleave", wait);
    on(sheet, "pointerenter", ({ target }) => {
      if (target === sheet) wait();
    });
    on(sheet, "pointerleave", ({ target, pointerType, clientX }) => {
      // Past the window's own edge the pointer is still at the sidebar.
      if (target === sheet && pointerType === "mouse" && clientX > 0) turn(false, GRACE_MS);
    });
    on(window, "pointermove", ({ clientX }) => {
      if (clientX > EDGE) sentAway = false;
    });
    on(window, "pointerdown", ({ target }) => {
      if (!(target instanceof Node && sheet.contains(target))) turn(false, 0);
    });
    on(window, "keydown", ({ key }) => {
      if (key !== "Escape") return;
      sentAway = true;
      turn(false, 0);
    });
    return () => {
      clearTimeout(timer);
      listening.abort();
      setOut(false);
    };
  }, [hidden]);

  return over;
}
