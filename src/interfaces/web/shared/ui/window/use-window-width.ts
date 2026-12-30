import { useMediaQuery } from "./use-media-query";
import { WINDOW_WIDTHS } from "./window-widths";

/**
 * Whether the window is on one side of a named width: `useWindowWidth("phone", "upTo")` is the phone layout.
 *
 * @catalogue Behaviour
 * @instead `useMediaQuery` with a window width written out
 */
export function useWindowWidth(name: keyof typeof WINDOW_WIDTHS, side: "upTo" | "from"): boolean {
  return useMediaQuery(WINDOW_WIDTHS[name][side]);
}
