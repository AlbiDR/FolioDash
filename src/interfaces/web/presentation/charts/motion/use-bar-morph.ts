import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { prefersReducedMotion } from "../../../shared/motion/reduced-motion";
import { type BarDrawing, createBarMorph } from "./bar-morph";

/**
 * Moves the bars and the axes when the period `updateKey` changes. The controller settles after every render, so what it
 * starts from is what was drawn on screen. While `ready` is false the axis is still being measured: that drawing is never
 * painted and so never compared. See `createBarMorph` for the rules.
 */
export function useBarMorph(
  refs: {
    readonly plot: RefObject<SVGSVGElement | null>;
    readonly layer: RefObject<SVGGElement | null>;
    readonly value: RefObject<SVGGElement | null>;
    readonly time: RefObject<SVGGElement | null>;
  },
  id: string,
  drawing: BarDrawing,
  ready: boolean,
  updateKey: string | undefined,
  hidden: boolean,
): void {
  const [controller] = useState(() =>
    createBarMorph(() => {
      const { plot, layer, value, time } = refs;
      if (plot.current === null || layer.current === null) return null;
      return { svg: plot.current, layer: layer.current, axes: { value: value.current, time: time.current }, id };
    }),
  );
  // Read while rendering: the page still shows the period that leaves.
  const lastKey = useRef(updateKey);
  if (lastKey.current !== updateKey) {
    lastKey.current = updateKey;
    if (!prefersReducedMotion()) controller.leave(drawing.keys);
  }
  useLayoutEffect(() => {
    if (ready) controller.settle(drawing, updateKey, hidden);
  });
  // Hiding amounts takes effect at once.
  useLayoutEffect(() => {
    if (hidden) controller.hide();
  }, [hidden]);
  useLayoutEffect(
    () => () => {
      controller.stop();
    },
    [],
  );
}
