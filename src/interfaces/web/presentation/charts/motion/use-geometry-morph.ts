import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { createSettle } from "../../../shared/motion/settle";
import { type Flight, flyCamera } from "./camera-flight";
import { type ChartView, isIdentity, mapTo, viewAlong, viewOf } from "./geometry-morph";
import type { ChartGeometry } from "../line-chart-geometry";

/**
 * Morphs the drawn series from the previous period's view to the new one when the period changes, as a camera: the
 * drawing that spans more time zooms whole and opaque, and the other takes over at the end, every view on the way draws the data exactly,
 * and the marks stay round (camera-flight.ts, geometry-morph.ts). Only transforms and opacity move; the settled geometry
 * is the exact one computed for the new period. A period chosen while a morph still runs starts from the view on screen
 * at that moment, so an interrupted morph never jumps. First paint, reduced motion and browsers without the animation
 * API draw the new chart at once.
 *
 * `frame` is the unmoving group around the layer, clipped to the plot (`clip`, a clip path's id) while the camera moves.
 */
export function useGeometryMorph(
  layer: RefObject<SVGGElement | null>,
  geometry: ChartGeometry,
  updateKey: string | undefined,
  layoutReady = true,
  frame: RefObject<SVGGElement | null> | null = null,
  clip: string | null = null,
): void {
  const [motion] = useState(() => createMotion());
  const [settle] = useState(() => createSettle<ChartGeometry>());
  const morphing = useRef<SVGGElement | null>(null);
  const flight = useRef<Flight | null>(null);
  // The old drawing, copied while it is still on screen: the render that changes the period is about to replace it.
  const lastKey = useRef(updateKey);
  const old = useRef<SVGGElement | null>(null);
  if (lastKey.current !== updateKey) {
    lastKey.current = updateKey;
    old.current = layer.current === null ? null : (layer.current.cloneNode(true) as SVGGElement);
  }
  useLayoutEffect(() => {
    if (!layoutReady) return;
    const { before, changed } = settle(geometry, updateKey);
    const node = layer.current;
    if (node === null) return;
    morphing.current = node;
    // Where the camera is, read before the running morph is ended.
    const running = flight.current;
    let seen: ChartView | null = null;
    if (running !== null && running.animation.playState === "running") {
      seen = viewAlong(running.views, running.drawing, running.animation.effect?.getComputedTiming().progress ?? 0);
    }
    if (before !== geometry) {
      running?.end();
      flight.current = null;
      motion.stop(node);
    }
    const ghost = old.current;
    if (!changed || before === null) return;
    old.current = null;
    const to = viewOf(geometry);
    const drawn = running !== null && seen !== null ? running.drawing : viewOf(before);
    const from = seen ?? drawn;
    if (to === null || from === null || drawn === null || isIdentity(mapTo(to, from))) return;
    flight.current = flyCamera({
      motion,
      node,
      frame: frame?.current ?? null,
      ghost,
      ghostDrawing: drawn,
      from,
      to,
      clip,
      foot: to.plot.top + to.plot.height,
      // A change of scale across a whole chart: the longer, softer-ended move of a section changing size.
      timing: timingFrom(getComputedStyle(node), "--time-arrival", "--ease-morph"),
    });
  });
  useLayoutEffect(
    () => () => {
      flight.current?.end();
      if (morphing.current !== null) motion.stop(morphing.current);
      flight.current = null;
    },
    [motion],
  );
}
