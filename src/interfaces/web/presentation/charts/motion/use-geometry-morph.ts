import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { createSettle } from "../../../shared/motion/settle";
import {
  type ChartView,
  type MorphTransform,
  cameraViews,
  isIdentity,
  mapTo,
  viewAlong,
  viewOf,
} from "./geometry-morph";
import type { ChartGeometry } from "../line-chart-geometry";

/** A morph in flight: the views its camera passes through, and the drawing it moves. */
interface Flight {
  readonly animation: Animation;
  readonly views: readonly ChartView[];
  readonly drawing: ChartView;
}

/** CSS matrix() takes comma-separated numbers; fixed precision keeps every frame a plain decimal. */
function matrix(map: MorphTransform): string {
  return `matrix(${[map.scaleX, 0, 0, map.scaleY, map.translateX, map.translateY].map((value) => value.toFixed(6)).join(", ")})`;
}

/**
 * Morphs the drawn series from the previous period's view to the new one when the period changes, as a camera: every
 * view on the way draws the data exactly, zooming at a steady rate (geometry-morph.ts). Only the layer's transform
 * moves; the settled geometry is the exact one computed for the new period. A period chosen while a morph still runs
 * starts from the view on screen at that moment, not from where the last morph began. First paint, reduced motion and
 * browsers without the animation API draw the new chart at once.
 */
export function useGeometryMorph(
  layer: RefObject<SVGGElement | null>,
  geometry: ChartGeometry,
  updateKey: string | undefined,
  layoutReady = true,
): void {
  const [motion] = useState(() => createMotion());
  const [settle] = useState(() => createSettle<ChartGeometry>());
  const morphing = useRef<SVGGElement | null>(null);
  const flight = useRef<Flight | null>(null);
  useLayoutEffect(() => {
    if (!layoutReady) return;
    const { before, changed } = settle(geometry, updateKey);
    const node = layer.current;
    if (node === null) return;
    morphing.current = node;
    // Where the camera is, read before the running morph is stopped.
    const running = flight.current;
    let seen: ChartView | null = null;
    if (running !== null && running.animation.playState === "running") {
      seen = viewAlong(running.views, running.drawing, running.animation.effect?.getComputedTiming().progress ?? 0);
    }
    if (before !== geometry) {
      motion.stop(node);
      flight.current = null;
    }
    if (!changed || before === null) return;
    const to = viewOf(geometry);
    const from = seen ?? viewOf(before);
    if (to === null || from === null || isIdentity(mapTo(to, from))) return;
    const views = cameraViews(from, to);
    const animation = motion.play(
      node,
      views.map((view) => ({ transform: matrix(mapTo(to, view)) })),
      timingFrom(getComputedStyle(node)),
    );
    flight.current = animation === null ? null : { animation, views, drawing: to };
  });
  useLayoutEffect(
    () => () => {
      if (morphing.current !== null) motion.stop(morphing.current);
      flight.current = null;
    },
    [motion],
  );
}
