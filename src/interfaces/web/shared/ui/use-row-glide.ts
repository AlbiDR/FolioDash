import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { createMotion } from "../motion/animate";
import { createRowGlide, type RowGlideOptions } from "./row-glide";

/**
 * Glides the rows under `root` that match `rowSelector` to their new places when
 * `orderKey` changes. The controller settles after every render, so the resting
 * positions it compares against are always the ones on screen. See
 * `createRowGlide` for the rules. `upTo` is the longest way, in windows, a row still glides: past it the row is simply
 * there, as a box is past the same height (`useHeightGlide`). `options` names another clock, and the rows that leave: they
 * give up their room at once and fade where they stood, so the others start in the frame of the change.
 *
 * @catalogue Motion
 * @instead rows that jump when their order changes
 */
export function useRowGlide(
  root: RefObject<HTMLElement | null>,
  rowSelector: string,
  orderKey: string,
  upTo = Infinity,
  options: RowGlideOptions = {},
): void {
  const [state] = useState(() => ({
    glide: createRowGlide(() => root.current, rowSelector, createMotion(), upTo, options),
    key: orderKey,
    columns: options.columns,
  }));
  // Read while rendering: the page still shows where the rows that leave stood, whatever has moved them since.
  if (options.leaving !== undefined && state.key !== orderKey)
    state.glide.look(options.columns !== undefined && options.columns === state.columns);
  useLayoutEffect(() => {
    state.key = orderKey;
    state.columns = options.columns;
    state.glide.settle(orderKey);
  });
}
