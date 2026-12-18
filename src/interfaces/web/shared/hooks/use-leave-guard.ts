import { useEffect } from "preact/hooks";
import { useReportedLock } from "./use-reported-lock";

/**
 * Keeps unsaved work from being lost without a word. While `unsaved` is true the browser asks before a reload or a
 * closed tab, and, given `report`, the screen tells the app, which asks before a move to another tab of FolioDash.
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
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
    };
  }, [unsaved]);
}
