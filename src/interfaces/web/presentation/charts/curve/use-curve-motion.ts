import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import type { ChartGeometry } from "../line-chart-geometry";
import { type ChartView, viewAt, viewOf, zoomTime } from "../motion/geometry-morph";
import { type AxisPair, type AxisRide, copyAxes, rideAxes } from "./axis-ride";
import { type CurveParts, type CurveScene, curveParts, mixedScene, paintCurve, placeMarks } from "./curve-paint";

/** How far outside the screen a chart still counts as seen, so it is drawn before its first pixel shows. */
const NEAR = "200px";

/** Whether any part of the chart around `layer` is on the screen or close to it. True until the browser has said so. */
function useNearScreen(layer: RefObject<SVGGElement | null>): RefObject<boolean> {
  const near = useRef(true);
  useLayoutEffect(() => {
    const chart = layer.current?.ownerSVGElement;
    if (chart == null) return;
    const watch = new IntersectionObserver((entries) => (near.current = entries.at(-1)?.isIntersecting ?? true), {
      rootMargin: NEAR,
    });
    watch.observe(chart);
    return () => {
      watch.disconnect();
    };
  }, []);
  return near;
}

/** A change of period under way. */
interface Moving {
  readonly from: ChartView;
  readonly before: CurveScene;
  readonly axes: AxisRide | null;
  readonly clock: Animation;
  frame: number;
}

/**
 * Draws a chart's curve and moves it from one period to the next. A period is a view of a curve over the
 * whole history, so a change of period moves the view. Another step has a curve of its own, and the line goes from one to
 * the other day by day. Every frame is the same drawing a chart at rest has (curve-paint.ts): nothing is
 * copied, read back or handed over at the end. A period chosen on the way goes on from the view on screen. The first
 * drawing, reduced motion and a new size draw at once.
 *
 * `frame` is clipped to the plot (`clip`, a clip path's id) while the view moves.
 */
export function useCurveMotion(options: {
  readonly layer: RefObject<SVGGElement | null>;
  readonly frame: RefObject<SVGGElement | null>;
  readonly clip: string;
  /** Null for a chart that has no curve, which draws nothing here. */
  readonly scene: CurveScene | null;
  readonly geometry: ChartGeometry;
  readonly updateKey: string;
  /** Whether the room of the value labels is known, so the plot has its size. */
  readonly ready: boolean;
  readonly axes: { readonly value: RefObject<SVGGElement | null>; readonly time: RefObject<SVGGElement | null> };
  readonly hidden: boolean;
}): void {
  const { layer, scene, geometry, updateKey, hidden } = options;
  const [motion] = useState(() => createMotion());
  const shown = useRef<{ view: ChartView; scene: CurveScene } | null>(null);
  const goal = useRef<{ view: ChartView; scene: CurveScene } | null>(null);
  const moving = useRef<Moving | null>(null);
  const parts = useRef<{ readonly root: Element; readonly scene: CurveScene; readonly found: CurveParts } | null>(null);
  const near = useNearScreen(layer);
  const key = useRef(updateKey);
  const wasHidden = useRef(hidden);
  const old = useRef<{ readonly axes: AxisPair; readonly hidden: boolean } | null>(null);
  // Copied while they are still on screen: the render that changes the period is about to replace them.
  if (scene !== null && key.current !== updateKey) {
    key.current = updateKey;
    if (shown.current !== null) {
      const axes = { value: options.axes.value.current, time: options.axes.time.current };
      // Copied with the labels still fading out, which the next change takes over as strong as they are.
      old.current = { axes: copyAxes(axes), hidden: wasHidden.current };
      moving.current?.axes?.dropGhosts();
    }
  }

  const end = (): void => {
    const now = moving.current;
    if (now === null) return;
    moving.current = null;
    cancelAnimationFrame(now.frame);
    now.axes?.end();
    if (layer.current !== null) motion.stop(layer.current);
    options.frame.current?.removeAttribute("clip-path");
  };
  const paint = (): void => {
    const root = layer.current;
    const to = goal.current;
    if (root === null || to === null) return;
    if (parts.current?.root !== root || parts.current.scene !== to.scene)
      parts.current = { root, scene: to.scene, found: curveParts(root) };
    const now = moving.current;
    const share = now === null ? 1 : (now.clock.effect?.getComputedTiming().progress ?? 1);
    if (now !== null && now.clock.playState !== "running") end();
    const still = moving.current;
    const view = still === null ? to.view : viewAt(still.from, to.view, share);
    const scene = still === null ? to.scene : mixedScene(still.before, to.scene, share);
    paintCurve(parts.current.found, scene, view, still === null ? null : { before: still.before, share });
    placeMarks(root, view, still !== null);
    still?.axes?.at(view, share);
    shown.current = { view, scene };
  };
  const tick = (): void => {
    // Out of sight only the drawing waits. The clock goes on, so a chart scrolled to joins the change where it is by then.
    if (near.current || moving.current?.clock.playState !== "running") paint();
    if (moving.current !== null) moving.current.frame = requestAnimationFrame(tick);
  };

  useLayoutEffect(() => {
    const root = layer.current;
    const view = viewOf(geometry);
    if (scene === null || root === null || view === null) return;
    // Until the room of the value labels is known the plot has another width, which would be drawn for nothing.
    if (!options.ready) return;
    const last = shown.current;
    const same = goal.current?.scene === scene && sameView(goal.current.view, view);
    goal.current = { view, scene };
    const copied = old.current;
    old.current = null;
    if (copied !== null && last !== null) {
      end();
      if (sameView(last.view, view) && last.scene === scene) return;
      // The clock moves nothing by itself: it is asked on every frame how far the change is. Another step in the same
      // period moves no date and no axis, only the line to its new points, so it takes the time of a changed state.
      const still = sameView(last.view, view);
      const pace = still ? (["--time-state", "--ease-state"] as const) : (["--time-arrival", "--ease-morph"] as const);
      const timing = timingFrom(getComputedStyle(root), ...pace);
      const duration = timing.duration * zoomTime(last.view, view);
      const clock = motion.play(root, [{}, {}], { ...timing, duration });
      if (clock !== null) {
        options.frame.current?.setAttribute("clip-path", `url(#${options.clip})`);
        const live = { value: options.axes.value.current, time: options.axes.time.current };
        const axes = rideAxes(live, copied.axes, { from: last.view, to: view }, !hidden && !copied.hidden);
        moving.current = { from: last.view, before: last.scene, axes, clock, frame: 0 };
        tick();
        return;
      }
    }
    if (!same || moving.current !== null) paint();
  });
  useLayoutEffect(() => {
    wasHidden.current = hidden;
    if (hidden) moving.current?.axes?.dropGhosts();
  }, [hidden]);
  useLayoutEffect(() => end, []);
}

function sameView(left: ChartView, right: ChartView): boolean {
  const flat = ({ time, value, plot }: ChartView): number[] => [
    ...time,
    ...value,
    plot.left,
    plot.top,
    plot.width,
    plot.height,
  ];
  const other = flat(right);
  return flat(left).every((entry, index) => entry === other[index]);
}
