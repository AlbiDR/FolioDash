import { useLayoutEffect, useRef } from "preact/hooks";

/**
 * The keys listed now that were not listed before: rows a search, a filter or an opened group has just brought in.
 * Before anything was listed (the first render) nothing counts as arriving, so a screen never fades in as a whole.
 */
export function arrivingKeys(keys: readonly string[], before: ReadonlySet<string> | null): ReadonlySet<string> {
  return before === null ? new Set() : new Set(keys.filter((key) => !before.has(key)));
}

/**
 * The rows that arrived since the previous render. Only they fade in; a row that stays keeps its element and is never
 * faded again. The counterpart of useLeavingRows.
 *
 * @catalogue Motion
 * @instead fading every row in on each render
 */
export function useArrivingKeys(keys: readonly string[]): ReadonlySet<string> {
  const listed = useRef<ReadonlySet<string> | null>(null);
  const arriving = arrivingKeys(keys, listed.current);
  useLayoutEffect(() => {
    listed.current = new Set(keys);
  });
  return arriving;
}
