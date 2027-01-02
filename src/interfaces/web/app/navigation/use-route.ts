import type { RefObject } from "preact";
import { useCallback, useState } from "preact/hooks";
import { useReadPlaces } from "../platform/use-read-places";
import { type Route, hrefOf, isOfSession, navEntryOf, routeFrom, trailTo } from "../routes";

/** The page on screen, the pages that led to it, and where each of them was left. */
export function useRoute(page: RefObject<HTMLElement | null>) {
  const [route, setRoute] = useState<Route>(routeFrom(window.location.hash));
  // The screens that led here, so the title bar's arrow goes one of them back.
  const [trail, setTrail] = useState<readonly Route[]>([route]);
  const places = useReadPlaces(page, hrefOf(route));
  const [navigationEntry, setNavigationEntry] = useState(() => navEntryOf(route));
  /** The session is about to change. A fund and a month belong to the one that is left. */
  const leaveFund = useCallback((): void => {
    if (!isOfSession(routeFrom(window.location.hash))) return;
    window.history.replaceState(null, "", "#overview");
    setRoute(routeFrom("#overview"));
    setTrail([routeFrom("#overview")]);
  }, []);
  /** The session has changed: the way here may hold a fund of the one before. */
  const forgetWay = useCallback((): void => {
    setTrail((way) => way.slice(-1));
    places.forget();
  }, [places]);
  return {
    route,
    trail,
    places,
    navigationEntry,
    setNavigationEntry,
    show: (destination: Route): void => {
      setRoute(destination);
      setTrail((way) => trailTo(way, destination));
      places.turn(hrefOf(destination), trail.map(hrefOf));
    },
    /** Another month or fund of the page on screen, which stays where it is. */
    step: (destination: Route): void => {
      setRoute(destination);
      setTrail((way) => trailTo(way, destination));
      places.step(hrefOf(destination));
    },
    leaveFund,
    forgetWay,
  };
}

export type RouteState = ReturnType<typeof useRoute>;
