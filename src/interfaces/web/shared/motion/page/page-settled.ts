import { isReturnedToFurtherDown } from "./page-return";
import { useLayoutEffect, useState } from "preact/hooks";
import { UNTOLD_MS } from "../../hooks/told-wait";

/** The movement a press starts has ended by then: the longest one, a thumb with its hold, takes 520ms. */
export const REST_MS = 600;

/** What shows that a person already uses the page: then nothing of it may be missing. */
const USED = ["scroll", "wheel", "touchmove", "pointerdown", "keydown"] as const;

/**
 * False on the page the app opens or reloads with, and on one returned to at the place where it was left: those are whole
 * from their first frame, so nothing in them moves later and the place is there.
 */
export function cameFromAnotherPage(): boolean {
  return document.getElementById("main-content")?.dataset["arrival"] === "entered" && !isReturnedToFurtherDown();
}

/**
 * How long a page that is loading says nothing. A press inside the app has already waited with the old page in view, so what
 * is still missing then is said at once. On the page the app opens with, a short load leaves the shell steady.
 */
export const untoldLoading = (): number => (cameFromAnotherPage() ? 0 : UNTOLD_MS);

/**
 * Whether the page may draw what lies below the first screen. A page opened from another one of the app draws its upper
 * part first and the rest once it has arrived, so the press that opened it is answered in half the time. It draws the rest
 * at once when it is scrolled, pressed or typed in. A page the app opens with is drawn whole.
 *
 * @catalogue Motion
 * @instead a page change that waits for parts nobody sees yet
 */
export function usePageSettled(): boolean {
  const [settled, setSettled] = useState(() => !cameFromAnotherPage());
  useLayoutEffect(() => {
    if (settled) return undefined;
    const settle = (event?: Event): void => {
      // A press outside the page is on its way to another one.
      if (event?.type === "pointerdown" && !(event.target instanceof Element && event.target.closest("main") !== null))
        return;
      setSettled(true);
    };
    const timer = setTimeout(() => {
      settle();
    }, REST_MS);
    for (const type of USED) window.addEventListener(type, settle, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      for (const type of USED) window.removeEventListener(type, settle, { capture: true });
    };
  }, [settled]);
  return settled;
}
