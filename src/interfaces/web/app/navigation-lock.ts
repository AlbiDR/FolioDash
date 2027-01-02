import { type Route, routeFrom, subjectOf } from "./routes";

/** What is holding the person on this screen: an import under review, an expense draft, or values not saved yet. */
export type NavigationLock = "import" | "expense" | "draft";

export const LEAVE_MESSAGE: Readonly<Record<NavigationLock, string>> = {
  import: "Finish the import or go back to the list before leaving. Your reviewed answers are still here.",
  expense: "Save or discard your expenses before leaving. If a save is not confirmed, check it first.",
  draft: "What you entered here is not saved yet. Save it first, or leave without saving and lose it.",
};

/**
 * The lock that names the notice. An expense draft wins when both are held; unsaved import values come last, as the
 * only lock the person may leave through.
 */
export function activeLock(importLocked: boolean, expenseLocked: boolean, unsaved = false): NavigationLock | null {
  return expenseLocked ? "expense" : importLocked ? "import" : unsaved ? "draft" : null;
}

/**
 * Stops a click on an in-app link that would leave the screen, or its fund or month, while a lock is held, so no history entry is made. A
 * move that is not a click (the address bar, Back) is caught by the hash change handler instead.
 */
export function guardLockedLinks(
  event: MouseEvent,
  lock: NavigationLock | null,
  route: Route,
  setNotice: (message: string, destination: string) => void,
): void {
  if (lock === null || !(event.target instanceof Element)) return;
  const link = event.target.closest<HTMLAnchorElement>("a[href]");
  if (link === null || link.target === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    return;
  const destination = new URL(link.href);
  if (
    destination.origin === window.location.origin &&
    destination.pathname === window.location.pathname &&
    destination.hash !== "#main-content" &&
    subjectOf(routeFrom(destination.hash)) !== subjectOf(route)
  ) {
    event.preventDefault();
    setNotice(LEAVE_MESSAGE[lock], destination.hash);
  }
}
