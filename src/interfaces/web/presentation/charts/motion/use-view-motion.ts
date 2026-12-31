import type { RefObject } from "preact";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";
import { type AxisPair, type AxisRide, copyAxes, type DatePlaces, rideAxes } from "./axis-ride";
import { type ChartView, viewAt, zoomTime } from "./chart-view";
import { handOver, prepareWorker, type StandIn } from "../worker/hand-over";
import type { Picture } from "../worker/messages";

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

/** What was drawn when a change began, and how far the change is, from 0 to 1. */
export interface SceneChange<Scene> {
  readonly before: Scene;
  readonly share: number;
}

/** How one kind of chart draws what it shows, its scene. */
export interface SceneDrawing<Scene> {
  /** How two scenes differ: not at all, by something that moves, or so much that nothing leads from one to the other. */
  compare(before: Scene, to: Scene): "same" | "moves" | "apart";
  /** What is on the screen at `share` of the way, for a change that starts from there. */
  mix(before: Scene, to: Scene, share: number): Scene;
  /** Draws `to` in `view`; with `change`, on the way from what was before. */
  paint(root: SVGGElement, to: Scene, view: ChartView, change: SceneChange<Scene> | null): void;
  /** The change with how the chart looks, for a worker to draw it in Safari (worker/hand-over.ts). */
  picture(root: SVGGElement, before: Scene, to: Scene): Picture;
  /** Where the labels of the date axis stand, for a chart that does not name them by their time. */
  dates?(before: Scene, to: Scene): DatePlaces;
}

/** A change of period under way. */
interface Moving<Scene> {
  readonly from: ChartView;
  readonly before: Scene;
  readonly axes: AxisRide | null;
  readonly clock: Animation;
  readonly standIn: StandIn | null;
  frame: number;
}

/**
 * Moves a chart from one period to the next. A period is a view of the chart's whole history, so a change of period moves
 * the view, and every frame is drawn afresh in it, as a chart at rest is: nothing is stretched, read back or handed over
 * at the end. Another scene in the same view, such as another step, changes on the clock of a changed state. A period
 * chosen on the way goes on from what is on the screen. The first drawing, reduced motion and a new size draw at once.
 *
 * `frame` is clipped to the plot (`clip`, a clip path's id) while the view moves.
 */
export function useViewMotion<Scene>(options: {
  readonly layer: RefObject<SVGGElement | null>;
  readonly frame: RefObject<SVGGElement | null>;
  readonly clip: string;
  /** Null for a chart that has nothing to draw this way. */
  readonly scene: Scene | null;
  /** Null when an axis or the plot has no extent. */
  readonly view: ChartView | null;
  /** The same object in every render. */
  readonly drawing: SceneDrawing<Scene>;
  readonly updateKey: string | undefined;
  /** Whether the room of the value labels is known, so the plot has its size. */
  readonly ready: boolean;
  readonly axes: { readonly value: RefObject<SVGGElement | null>; readonly time: RefObject<SVGGElement | null> };
  readonly hidden: boolean;
}): void {
  const { layer, scene, view, drawing, updateKey, hidden } = options;
  const [motion] = useState(() => createMotion());
  const shown = useRef<{ view: ChartView; scene: Scene } | null>(null);
  const goal = useRef<{ view: ChartView; scene: Scene } | null>(null);
  const moving = useRef<Moving<Scene> | null>(null);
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
    now.standIn?.end();
    if (layer.current !== null) motion.stop(layer.current);
    options.frame.current?.removeAttribute("clip-path");
  };
  const paint = (): void => {
    const root = layer.current;
    const to = goal.current;
    if (root === null || to === null) return;
    const now = moving.current;
    const share = now === null ? 1 : (now.clock.effect?.getComputedTiming().progress ?? 1);
    if (now !== null && now.clock.playState !== "running") end();
    const still = moving.current;
    const view = still === null ? to.view : viewAt(still.from, to.view, share);
    if (still?.standIn?.covers() !== true)
      drawing.paint(root, to.scene, view, still === null ? null : { before: still.before, share });
    still?.axes?.at(view, share);
    shown.current = { view, scene: still === null ? to.scene : drawing.mix(still.before, to.scene, share) };
  };
  const tick = (): void => {
    // Out of sight only the drawing waits. The clock goes on, so a chart scrolled to joins the change where it is by then.
    if (near.current || moving.current?.clock.playState !== "running") paint();
    if (moving.current !== null) moving.current.frame = requestAnimationFrame(tick);
  };

  useLayoutEffect(() => {
    const root = layer.current;
    if (scene === null || root === null || view === null) {
      // What was on its way has nowhere to go, and nothing leads from it to a later period.
      end();
      shown.current = null;
      goal.current = null;
      return;
    }
    // Until the room of the value labels is known the plot has another width, which would be drawn for nothing.
    if (!options.ready) return;
    const last = shown.current;
    const same = goal.current?.scene === scene && sameView(goal.current.view, view);
    goal.current = { view, scene };
    const copied = old.current;
    old.current = null;
    if (copied !== null && last !== null) {
      end();
      const differ = drawing.compare(last.scene, scene);
      // The clock moves nothing by itself: it is asked on every frame how far the change is. Another scene in the same
      // period moves no date and no axis, so it takes the time of a changed state.
      const still = sameView(last.view, view);
      if (differ === "apart" || (differ === "same" && still)) {
        paint();
        return;
      }
      const pace = still ? (["--time-state", "--ease-state"] as const) : (["--time-arrival", "--ease-zoom"] as const);
      const timing = timingFrom(getComputedStyle(root), ...pace);
      const duration = timing.duration * zoomTime(last.view, view);
      const clock = motion.play(root, [{}, {}], { ...timing, duration });
      if (clock !== null) {
        options.frame.current?.setAttribute("clip-path", `url(#${options.clip})`);
        const live = { value: options.axes.value.current, time: options.axes.time.current };
        const views = { from: last.view, to: view };
        // Labels copied while amounts were hidden say the mask alone, so they may fade as any other.
        const axes = rideAxes(live, copied.axes, views, !hidden || copied.hidden, drawing.dates?.(last.scene, scene));
        const picture = (): Picture => drawing.picture(root, last.scene, scene);
        const change = { from: last.view, view, picture };
        const standIn = near.current ? handOver(root, clock, options.clip, change) : null;
        moving.current = { from: last.view, before: last.scene, axes, clock, standIn, frame: 0 };
        tick();
        return;
      }
    }
    if (!same || moving.current !== null) paint();
    const now = moving.current;
    now?.standIn?.again({ from: now.from, view, picture: () => drawing.picture(root, now.before, scene) });
  });
  // The chart may come after its card, when there is something to draw.
  const drawn = scene !== null;
  useEffect(() => prepareWorker(layer.current), [drawn]);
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
