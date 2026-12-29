import { useEffect } from "preact/hooks";
import { useReportedLock } from "./use-reported-lock";

/** The screens that hold unsaved work now. */
const guarding = new Set<object>();

/** Whether leaving would lose something. The app asks this before it replaces the page by itself with a newer version. */
export const holdsUnsavedWork = (): boolean => guarding.size > 0;

/**
 * Keeps unsaved work from being lost without a word. While `unsaved` is true the browser asks before a reload or a
 * closed tab, no newer version of the app takes the page's place by itself, and, given `report`, the screen tells the app, which asks before a move to another tab of FolioDash.
 * A screen that goes away reports nothing unsaved any more.
 *
 * @catalogue Behaviour
 * @instead a `beforeunload` listener written by hand
 */
export function useLeaveGuard(unsaved: boolean, report?: (unsaved: boolean) => void): void {
  useReportedLock(unsaved, report);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
    };
    const guard = {};
    guarding.add(guard);
    window.addEventListener("beforeunload", warn);
    return () => {
      guarding.delete(guard);
      window.removeEventListener("beforeunload", warn);
    };
  }, [unsaved]);
}
