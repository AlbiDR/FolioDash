import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { createMotion } from "../motion/animate";
import { createRowGlide } from "./row-glide";

/**
 * Glides the rows under `root` that match `rowSelector` to their new places when
 * `orderKey` changes. The controller settles after every render, so the resting
 * positions it compares against are always the ones on screen. See
 * `createRowGlide` for the rules. `upTo` is the longest way, in windows, a row still glides: past it the row is simply
 * there, as a box is past the same height (`useHeightGlide`).
 *
 * @catalogue Motion
 * @instead rows that jump when their order changes
 */
export function useRowGlide(
  root: RefObject<HTMLElement | null>,
  rowSelector: string,
  orderKey: string,
  upTo = Infinity,
): void {
  const [glide] = useState(() => createRowGlide(() => root.current, rowSelector, createMotion(), upTo));
  useLayoutEffect(() => {
    glide.settle(orderKey);
  });
}
