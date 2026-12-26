import { type Motion, type MotionTiming } from "../../../shared/motion/animate";
import { type HeldShade, holdShade } from "./camera-paint";
import { type DrawingGlide, glideDrawing } from "./drawing-glide";
import { type ChartView, type MorphTransform, cameraViews, mapAlong, mapTo, plotAlong } from "./geometry-morph";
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

/**
 * The keyframes of a drawing along the camera: its map onto each view, and the scale the marks must cancel to stay round
 * (`--camera-x`, `--camera-y`, read by `[data-morphing] circle` in chart-arrival.css).
 */
export function cameraFrames(views: readonly ChartView[], drawing: ChartView): Keyframe[] {
  const last = Math.max(1, views.length - 1);
  return views.map((view, index) => {
    const map = mapTo(drawing, view);
    return {
      offset: index / last,
      transform: matrix(map),
      "--camera-x": String(map.scaleX),
      "--camera-y": String(map.scaleY),
    };
  });
}

/** Gives each id in a copy a name of its own and points the copy's paint at it, so no id repeats the layer's. */
function renameIds(copy: Element): void {
  const renamed = [...copy.querySelectorAll("[id]")].map((element) => {
    const from = element.id;
    element.id = `${from}-copy`;
    return from;
  });
  if (renamed.length === 0) return;
  for (const name of ["style", "mask"]) {
    for (const element of copy.querySelectorAll(`[${name}]`)) {
      let value = element.getAttribute(name) ?? "";
      for (const id of renamed)
        for (const end of [")", '"', "'"]) value = value.split(`#${id}${end}`).join(`#${id}-copy${end}`);
      element.setAttribute(name, value);
    }
  }
}

/**
 * Flies the camera from `from` to `to`. The settled drawing in `node` (drawn in `to`) flies whole and opaque all the
 * way, starting in the shape the old drawing had and gliding into its own (drawing-glide.ts), so no drawing ever takes
 * over from another. A copy of the old one, `ghost`, drawn in `ghostDrawing`, carries beneath it only the lines and diamonds
 * the new one has no counterpart for, which fade as they leave. Both ride the same views, so every mark follows the zoom,
 * and both are clipped to the plot while they move, so a long history zoomed in never crosses the axes. Returns null
 * when nothing should move (reduced motion, or no animation support).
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
  /** The foot of the plot, where the fills fade out, in the chart's coordinates. */
  readonly foot: number;
  readonly timing: MotionTiming;
}): Flight | null {
  const { motion, node, frame, ghost, from, to } = options;
  const views = cameraViews(from, to);
  const copy = options.ghostDrawing === null ? null : ghost;
  // Ends the flight once: a flight ended by a newer one must not undo the newer one's attributes when its animation's
  // `finished` settles a moment later.
  let over = false;
  let shade: HeldShade | null = null;
  let glide: DrawingGlide | null = null;
  const finish = (): void => {
    if (over) return;
    over = true;
    node.removeAttribute("data-morphing");
    frame?.removeAttribute("clip-path");
    ghost?.remove();
    glide?.release();
    shade?.release();
  };
  node.setAttribute("data-morphing", "");
  if (frame !== null && options.clip !== null) frame.setAttribute("clip-path", `url(#${options.clip})`);
  if (copy !== null && options.ghostDrawing !== null) {
    copy.setAttribute("data-morphing", "");
    copy.classList.add("camera-ghost");
    copy.setAttribute("aria-hidden", "true");
    copy.setAttribute("pointer-events", "none");
    // The copy is of the previous render, which may hold amounts the next one hides: it is a picture, so it carries
    // none (privacy hides amounts at once), and ids of its own, so its fills keep the copy's gradients, not the layer's.
    copy.querySelectorAll("[data-value]").forEach((element) => {
      element.removeAttribute("data-value");
    });
    renameIds(copy);
    node.parentNode?.insertBefore(copy, node);
    motion.play(copy, cameraFrames(views, options.ghostDrawing), options.timing);
  }
  const animation = motion.play(node, cameraFrames(views, to), options.timing);
  if (animation === null) {
    finish();
    return null;
  }
  // The shading follows the line, frame by frame.
  shade = holdShade(node, options.foot);
  if (copy !== null && options.ghostDrawing !== null)
    glide = glideDrawing({ node, ghost: copy, ghostView: options.ghostDrawing, from, to });
  const lay = (): void => {
    const progress = animation.effect?.getComputedTiming().progress ?? 1;
    const map = mapAlong(views, to, progress);
    glide?.follow(progress, map, plotAlong(views, progress) ?? to.plot);
    shade?.follow(map);
  };
  lay();
  const follow = (): void => {
    if (over) return;
    lay();
    requestAnimationFrame(follow);
  };
  requestAnimationFrame(follow);
  const end = (): void => {
    animation.cancel();
    finish();
  };
  animation.finished.then(finish, finish);
  return { animation, views, drawing: to, end };
}

/**
 * The plot's rectangle as a clip path's rectangle, padded only above and to the right, where the marks on the plot's
 * edge (the latest point's dot, the top of a line) sit beyond it. Left and below it is exact: padding there would show a
 * zoomed history 10px past the axes until the move ends and the settled chart is cut at the plot.
 */
export function clipRect(
  plot: ChartGeometry["plot"],
  pad = 10,
): { x: number; y: number; width: number; height: number } {
  return { x: plot.left, y: plot.top - pad, width: plot.width + pad, height: plot.height + pad };
}
