import type { RefObject } from "preact";
import { useRoom } from "../../shared/ui/window/use-room";

/** Where the cards of Portfolio, a fund and a month's report change their places, in pixels at the usual text size. */
const WIDTHS = [321, 341, 357, 720, 761, 1120] as const;

/** Tells the page which widths it has reached (`use-room.ts`): the page of every class `portfolio-dashboard`. */
export function usePageRoom(page: RefObject<HTMLElement | null>): void {
  useRoom(page, "portfolio", WIDTHS);
}
