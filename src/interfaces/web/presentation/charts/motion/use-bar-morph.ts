import type { RefObject } from "preact";
import { useLayoutEffect, useState } from "preact/hooks";
import { type BarSnapshot, createBarMorph } from "./bar-morph";

/**
 * Moves the bars under `plot` when the period `updateKey` changes. The controller
 * settles after every render, so the positions it compares against are the ones
 * drawn on screen. A null snapshot is a drawing whose axis is still being measured, which is never painted and so
 * never compared. See `createBarMorph` for the rules.
 */
export function useBarMorph(
  plot: RefObject<SVGSVGElement | null>,
  snapshot: BarSnapshot | null,
  updateKey: string | undefined,
): void {
  const [controller] = useState(() => createBarMorph(() => plot.current));
  useLayoutEffect(() => {
    if (snapshot !== null) controller.settle(snapshot, updateKey);
  });
}
