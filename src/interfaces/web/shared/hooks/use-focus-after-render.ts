import { useCallback, useEffect, useRef, useState } from "preact/hooks";

/** What to focus: an element's id, or a way to find it once the render has happened. */
export type FocusTarget = string | (() => HTMLElement | null | undefined);

/**
 * Moves focus to an element that a coming render shows, such as a fund row just added or the notice that offers undo.
 * Name the element by id, or give a way to find it, while changing state. The request asks for a render of its own, so
 * it is met even when nothing else changed, such as a second press of a button that shows the same problems. Once a
 * render shows the element, it takes focus and the page scrolls only as far as needed to show it. A request waits
 * until its element is shown. Call it from a component that stays on screen through the change.
 *
 * @catalogue Behaviour
 * @instead `requestAnimationFrame` or `setTimeout` before focusing something
 */
export function useFocusAfterRender(): (target: FocusTarget) => void {
  const pending = useRef<FocusTarget | null>(null);
  const [, ask] = useState(0);
  useEffect(() => {
    const target = pending.current;
    if (target === null) return;
    const node = typeof target === "string" ? document.getElementById(target) : target();
    if (node === null || node === undefined) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "nearest", behavior: "instant" });
    pending.current = null;
  });
  return useCallback((target: FocusTarget) => {
    pending.current = target;
    ask((count) => count + 1);
  }, []);
}
