import { type Motion, type MotionTiming } from "../../../shared/motion/animate";
import { type ChartView, type MorphTransform, cameraViews, mapTo } from "./geometry-morph";
import type { ChartGeometry } from "../line-chart-geometry";

/** A camera morph in flight: the views it passes through, the drawing it moves, and the way to end it now. */
export interface Flight {
  readonly animation: Animation;
  readonly views: readonly ChartView[];
  readonly drawing: ChartView;
  readonly end: () => void;
}

/** CSS matrix() takes comma-separated numbers; fixed precision keeps every frame a plain decimal. */
function matrix(map: MorphTransform): string {
  return `matrix(${[map.scaleX, 0, 0, map.scaleY, map.translateX, map.translateY].map((value) => value.toFixed(6)).join(", ")})`;
}

const smooth = (value: number): number => {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped * clamped * (3 - 2 * clamped);
};

/**
 * How far the new drawing has faded in at `progress` of the camera's way, and so how far the old one has faded out: the
 * two cross-fade over the middle of the move, the new one arriving first, so the picture is never emptier than either.
 */
export function crossFade(progress: number): { readonly arriving: number; readonly leaving: number } {
  return { arriving: smooth((progress - 0.05) / 0.6), leaving: 1 - smooth((progress - 0.3) / 0.65) };
}

/**
 * The keyframes of a drawing along the camera: its map onto each view, the scale the marks must cancel to stay round
 * (`--camera-x`, `--camera-y`, read by `[data-morphing] circle` in chart-arrival.css), and its opacity when it fades.
 */
export function cameraFrames(
  views: readonly ChartView[],
  drawing: ChartView,
  fade: "arriving" | "leaving" | null,
): Keyframe[] {
  const last = Math.max(1, views.length - 1);
  return views.map((view, index) => {
    const map = mapTo(drawing, view);
    return {
      transform: matrix(map),
      "--camera-x": String(map.scaleX),
      "--camera-y": String(map.scaleY),
      ...(fade === null ? {} : { opacity: String(crossFade(index / last)[fade]) }),
    };
  });
}

/**
 * Flies the camera from `from` to `to`. The settled drawing in `node` (drawn in `to`) arrives; a copy of the old one,
 * `ghost`, drawn in `ghostDrawing`, leaves beneath it, both on the same views so every mark follows the zoom. Both are
 * clipped to the plot while they move, so a long history zoomed in never crosses the axes. Returns null when nothing
 * should move (reduced motion, or no animation support).
 */
export function flyCamera(options: {
  readonly motion: Motion;
  readonly node: SVGGElement;
  readonly frame: SVGGElement | null;
  readonly ghost: SVGGElement | null;
  readonly ghostDrawing: ChartView | null;
  readonly from: ChartView;
  readonly to: ChartView;
  readonly clip: string | null;
  readonly timing: MotionTiming;
}): Flight | null {
  const { motion, node, frame, ghost, from, to } = options;
  const views = cameraViews(from, to);
  // Ends the flight once: a flight ended by a newer one must not undo the newer one's attributes when its animation's
  // `finished` settles a moment later.
  let over = false;
  const finish = (): void => {
    if (over) return;
    over = true;
    node.removeAttribute("data-morphing");
    frame?.removeAttribute("clip-path");
    ghost?.remove();
  };
  node.setAttribute("data-morphing", "");
  if (frame !== null && options.clip !== null) frame.setAttribute("clip-path", `url(#${options.clip})`);
  if (ghost !== null && options.ghostDrawing !== null) {
    ghost.setAttribute("data-morphing", "");
    ghost.classList.add("camera-ghost");
    ghost.setAttribute("aria-hidden", "true");
    ghost.setAttribute("pointer-events", "none");
    // The copy is of the previous render, which may hold amounts the next one hides: it is a picture, so it carries
    // none (privacy hides amounts at once), and no ids that would repeat the layer's.
    ghost.querySelectorAll("[id], [data-value]").forEach((element) => {
      element.removeAttribute("id");
      element.removeAttribute("data-value");
    });
    node.parentNode?.insertBefore(ghost, node);
    motion.play(ghost, cameraFrames(views, options.ghostDrawing, "leaving"), options.timing);
  }
  const animation = motion.play(node, cameraFrames(views, to, ghost === null ? null : "arriving"), options.timing);
  if (animation === null) {
    finish();
    return null;
  }
  const end = (): void => {
    animation.cancel();
    finish();
  };
  animation.finished.then(finish, finish);
  return { animation, views, drawing: to, end };
}

/** The plot's rectangle, padded for the marks that sit on its edge, as a clip path's rectangle. */
export function clipRect(
  plot: ChartGeometry["plot"],
  pad = 10,
): { x: number; y: number; width: number; height: number } {
  return { x: plot.left - pad, y: plot.top - pad, width: plot.width + 2 * pad, height: plot.height + 2 * pad };
}
