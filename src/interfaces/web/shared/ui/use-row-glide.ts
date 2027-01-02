import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { createMotion } from "../motion/animate";
import { createRowGlide, type RowGlideOptions } from "./row-glide";

/** How long the rows' box keeps its size before a resize is over, in milliseconds. */
const STILL_MS = 120;

/** Calls `look` when `node` has taken another size and kept it for a moment, so once for a resize and not on each frame. */
function watchResizes(node: HTMLElement, look: () => void): () => void {
  let width: number | null = null;
  let waiting = 0;
  const observer = new ResizeObserver(() => {
    const first = width === null;
    width = node.offsetWidth;
    // The first answer is the size the rows were just drawn at.
    if (first) return;
    clearTimeout(waiting);
    waiting = window.setTimeout(() => {
      // Another width that is not answered yet may have moved the rows to other columns: that answer comes first.
      if (node.offsetWidth === width) look();
    }, STILL_MS);
  });
  observer.observe(node);
  return () => {
    observer.disconnect();
    clearTimeout(waiting);
  };
}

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
    saysOnly: options.saysOnly,
  }));
  // Read while rendering: the page still shows where the rows that leave stood, whatever has moved them since.
  if (options.leaving !== undefined && state.key !== orderKey)
    state.glide.look(options.columns !== undefined && options.columns === state.columns);
  useLayoutEffect(() => {
    const onlySays = state.key === orderKey && state.saysOnly !== options.saysOnly;
    state.saysOnly = options.saysOnly;
    if (onlySays) return;
    state.key = orderKey;
    state.columns = options.columns;
    state.glide.settle(orderKey);
  });
  // A resize that keeps the columns draws nothing again, and the next change of columns has moved the rows before it is
  // known: the places are read once the resize is over.
  const followsWidth = options.columns !== undefined;
  useEffect(() => {
    const node = root.current;
    if (!followsWidth || node === null || typeof ResizeObserver === "undefined") return;
    return watchResizes(node, () => {
      state.glide.look(true);
    });
  }, [root, followsWidth]);
}
