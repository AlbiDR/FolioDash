import type { RefObject } from "preact";
import { useLayoutEffect, useRef } from "preact/hooks";
import type { usePageMotion } from "../../shared/ui/use-page-motion";
import { pageLoading } from "../app-views";
import { LEAVE_MESSAGE, type NavigationLock } from "../navigation-lock";
import { createPageGate } from "../platform/background-loading";
import { hrefOf, isStep, navEntryOf, routeFrom, subjectOf } from "../routes";
import type { Leaving } from "./use-leaving";
import type { RouteState } from "./use-route";

/** One for the app: a press on a page that is still loading waits here. */
const pageGate = createPageGate((page) => pageLoading(routeFrom(page).name));

/** Follows the address: refuses a page change while work is held, waits for a page that is loading, then turns the page. */
export function usePageChanges(props: {
  readonly page: RefObject<HTMLElement | null>;
  readonly pageMotion: ReturnType<typeof usePageMotion>;
  readonly lock: NavigationLock | null;
  readonly leave: Leaving;
  readonly way: RouteState;
  /** Finishes a switch into or out of demo mode that this page change overtakes. */
  readonly settleDemo: () => void;
}): void {
  const { page, pageMotion, lock, leave, way, settleDemo } = props;
  const { route, trail, places } = way;
  // Refresh the listener during commit so immediate navigation sees the route that just mounted.
  const openPage = useRef<(waited: boolean) => void>(() => undefined);
  const pressedOn = useRef<Element | null>(null);
  useLayoutEffect(() => {
    const update = (waited: boolean): void => {
      if (lock !== null && !leave.leaving.current && subjectOf(routeFrom(window.location.hash)) !== subjectOf(route)) {
        const destination = window.location.hash;
        window.history.replaceState(null, "", hrefOf(route));
        // The lock may have started while the press was waiting, after the selection had moved.
        way.setNavigationEntry(navEntryOf(route));
        leave.stopped(LEAVE_MESSAGE[lock], destination);
        return;
      }
      leave.clearNotice();
      const destination = routeFrom(window.location.hash);
      // Start moving the selection as soon as navigation is accepted, while the old page exits.
      way.setNavigationEntry(navEntryOf(destination));
      if (JSON.stringify(destination) === JSON.stringify(route)) {
        // Back on this page before the other one opened: its unsaved entries are guarded again.
        leave.leaving.current = false;
        pageMotion.cancel();
        settleDemo();
        return;
      }
      if (isStep(route, destination)) {
        // The page stays where it is: its figures step to the other month or fund, and what was pressed keeps the focus.
        pageMotion.cancel();
        settleDemo();
        way.step(destination);
        return;
      }
      // Everything above is asked again after the wait, by the listener of that moment.
      if (
        !waited &&
        !pageGate.pass(window.location.hash, () => {
          openPage.current(true);
        })
      )
        return;
      pageMotion.change(() => {
        settleDemo();
        way.show(destination);
        // shared-allow focus-after-frame: the page takes focus inside the page change's own transition, timed by the motion layer
        requestAnimationFrame(() => {
          // Someone who has moved on since the press, to the header for one, keeps the focus and the key they press there.
          const now = document.activeElement;
          if (now === pressedOn.current || now === document.body) page.current?.focus({ preventScroll: true });
        });
      });
    };
    openPage.current = update;
    const moved = (): void => {
      pressedOn.current = document.activeElement;
      update(false);
    };
    window.addEventListener("hashchange", moved);
    return () => {
      window.removeEventListener("hashchange", moved);
    };
  }, [lock, route, trail, places, pageMotion, settleDemo]);
}
