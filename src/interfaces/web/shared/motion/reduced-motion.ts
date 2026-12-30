import { useMediaQuery } from "../ui/window/use-media-query";

/** The media query for reduced motion. Only this file reads it; everything else asks the functions below. */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Whether the person has asked for reduced motion. Every shared motion primitive reads it here, and nowhere else.
 *
 * @catalogue Motion
 * @instead reading `prefers-reduced-motion` by hand
 */
export function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/**
 * Calls `listener` each time the person turns reduced motion on or off, with the new answer, and returns the way to
 * stop. A motion that is running settles at once when reduced motion is turned on, so it listens here.
 *
 * @catalogue Motion
 * @instead a `matchMedia` change listener for reduced motion written by hand
 */
export function onReducedMotionChange(listener: (reduced: boolean) => void): () => void {
  const preference = window.matchMedia(REDUCED_MOTION_QUERY);
  const changed = (): void => {
    listener(preference.matches);
  };
  preference.addEventListener("change", changed);
  return () => {
    preference.removeEventListener("change", changed);
  };
}

/**
 * Whether reduced motion is on, following the person's choice while the component is shown.
 *
 * @catalogue Motion
 * @instead `useMediaQuery` with the reduced-motion query
 */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY);
}
