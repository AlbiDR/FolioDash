import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { createSettle } from "../../../shared/motion/settle";
import { type AxesDrawn, type AxisFlight, type AxisGroups, flyAxes } from "./camera-axes";
import { type Flight, flyCamera } from "./camera-flight";
import { type ChartView, isIdentity, mapTo, viewAlong, viewOf } from "./geometry-morph";
import { sameLines } from "./drawing-glide";
import type { ChartGeometry } from "../line-chart-geometry";

/**
 * Morphs the drawn series from the previous period's view to the new one when the period or the point step
 * changes, as a camera: one drawing zooms whole and opaque, its line gliding from the old points' shape into the new
 * points' along the way, and the marks stay round (camera-flight.ts, drawing-glide.ts, geometry-morph.ts). The settled
 * geometry is the exact one computed for the new period. A period chosen while a morph still runs starts from the view on screen
 * at that moment, so an interrupted morph never jumps. First paint, reduced motion and browsers without the animation
 * API draw the new chart at once.
 *
 * `frame` is the unmoving group around the layer, clipped to the plot (`clip`, a clip path's id) while the camera moves.
 * `axes`, when given, makes the value and date axes ride the same camera (camera-axes.ts).
 */
/** The two axes of a chart, the id its clip paths take, and whether its amounts are hidden. */
export interface AxisRefs {
  readonly value: RefObject<SVGGElement | null>;
  readonly time: RefObject<SVGGElement | null>;
  readonly id: string;
  readonly hidden: boolean;
}

export function useGeometryMorph(
  layer: RefObject<SVGGElement | null>,
  geometry: ChartGeometry,
  updateKey: string | undefined,
  layoutReady = true,
  frame: RefObject<SVGGElement | null> | null = null,
  clip: string | null = null,
  axes: AxisRefs | null = null,
): void {
  const [motion] = useState(() => createMotion());
  const [settle] = useState(() => createSettle<ChartGeometry>());
  const morphing = useRef<SVGGElement | null>(null);
  const flight = useRef<Flight | null>(null);
  // The old drawing, copied while it is still on screen: the render that changes the period is about to replace it.
  const lastKey = useRef(updateKey);
  const old = useRef<SVGGElement | null>(null);
  // The axes are copied the same way, and whether amounts were hidden when they were drawn.
  const oldAxes = useRef<AxisGroups | null>(null);
  const axesFlight = useRef<AxisFlight | null>(null);
  const hiddenDrawn = useRef(axes?.hidden ?? false);
  const hiddenThen = useRef(false);
  if (lastKey.current !== updateKey) {
    lastKey.current = updateKey;
    old.current = layer.current === null ? null : (layer.current.cloneNode(true) as SVGGElement);
    const copy = (ref: RefObject<SVGGElement | null> | undefined): SVGGElement | null =>
      ref?.current == null ? null : (ref.current.cloneNode(true) as SVGGElement);
    oldAxes.current = axes === null ? null : { value: copy(axes.value), time: copy(axes.time) };
    hiddenThen.current = hiddenDrawn.current;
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
    let axesSeen: AxesDrawn | null = null;
    if (running !== null && running.animation.playState === "running") {
      seen = viewAlong(running.views, running.drawing, running.animation.effect?.getComputedTiming().progress ?? 0);
      axesSeen = axesFlight.current?.drawn() ?? null;
    }
    if (before !== geometry) {
      running?.end();
      axesFlight.current?.end();
      axesFlight.current = null;
      flight.current = null;
      motion.stop(node);
    }
    const ghost = old.current;
    const ghostAxes = oldAxes.current;
    if (!changed || before === null) return;
    old.current = null;
    oldAxes.current = null;
    const to = viewOf(geometry);
    const drawn = running !== null && seen !== null ? running.drawing : viewOf(before);
    const from = seen ?? drawn;
    if (to === null || from === null || drawn === null) return;
    // Another point step can redraw the line on the same axes; where the line stays too, nothing moves.
    if (isIdentity(mapTo(to, from)) && (ghost === null || sameLines(ghost, node))) return;
    const flown = flyCamera({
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
    flight.current = flown;
    if (axes === null || ghostAxes === null) return;
    if (flown === null) {
      ghostAxes.value?.remove();
      ghostAxes.time?.remove();
      return;
    }
    const flying = flyAxes({
      motion,
      live: { value: axes.value.current, time: axes.time.current },
      ghost: ghostAxes,
      views: flown.views,
      drawn,
      to,
      id: axes.id,
      timing: timingFrom(getComputedStyle(node), "--time-arrival", "--ease-morph"),
      seen: axesSeen,
      dropValueGhost: hiddenThen.current !== axes.hidden,
    });
    axesFlight.current = flying;
    const done = (): void => {
      flying?.end();
    };
    flown.animation.finished.then(done, done);
  });
  // Hiding amounts takes effect at once: the copy of the old value labels, which may show them, goes with it.
  useLayoutEffect(() => {
    hiddenDrawn.current = axes?.hidden ?? false;
    if (axes?.hidden === true) axesFlight.current?.dropGhosts();
  }, [axes?.hidden]);
  useLayoutEffect(
    () => () => {
      flight.current?.end();
      axesFlight.current?.end();
      if (morphing.current !== null) motion.stop(morphing.current);
      flight.current = null;
    },
    [motion],
  );
}
