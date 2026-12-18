import { useCallback, useEffect, useRef } from "preact/hooks";

/**
 * Moves focus to an element that a coming render shows, such as a fund row just added or the notice that offers undo.
 * Name the element by id while changing state. Once a render shows it, it takes focus and the page scrolls only as far
 * as needed to show it. A request waits until its element is shown.
 *
 * @catalogue Behaviour
 * @instead `setTimeout` before focusing something just added
 */
export function useFocusAfterRender(): (id: string) => void {
  const pending = useRef<string | null>(null);
  useEffect(() => {
    if (pending.current === null) return;
    const node = document.getElementById(pending.current);
    if (node === null) return;
    node.focus({ preventScroll: true });
    node.scrollIntoView({ block: "nearest", behavior: "instant" });
    pending.current = null;
  });
  return useCallback((id: string) => {
    pending.current = id;
  }, []);
}
