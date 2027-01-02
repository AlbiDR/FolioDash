import type { RefObject } from "preact";
import { useLayoutEffect, useMemo, useRef } from "preact/hooks";
import { markReturn } from "../../shared/motion/page/page-return";
import { createReadPlaces, landAt } from "./scroll-place";

/** Shows each page where it was left when it is returned to, and from its top when it is opened anew (UXC-17). */
export function useReadPlaces(page: RefObject<HTMLElement | null>, shown: string) {
  const next = useRef(0);
  const places = useMemo(() => {
    const kept = createReadPlaces();
    const start = (place: number | null): void => {
      next.current = place ?? 0;
      markReturn(page.current, place);
      window.scrollTo(0, 0);
    };
    return {
      ...kept,
      /** To be called in the change that takes the page on screen away. `way` are the screens that led to it. */
      turn: (to: string, way: readonly string[]): void => {
        start(kept.turnTo(to, way.includes(to)));
      },
      /** The page on screen stays, and has another address. */
      step: (to: string): void => {
        next.current = 0;
        kept.open(to);
      },
      openAnew: (): void => {
        start(null);
      },
    };
  }, []);
  useLayoutEffect(() => {
    places.open(shown);
  }, []);
  useLayoutEffect(() => {
    if (next.current > 0) landAt(next.current);
  }, [shown]);
  return places;
}
