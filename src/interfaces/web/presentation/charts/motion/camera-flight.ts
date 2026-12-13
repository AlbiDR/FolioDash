import { type Motion, type MotionTiming } from "../../../shared/motion/animate";
import { type HeldFade, holdFillFade } from "./camera-paint";
import { type ChartView, type MorphTransform, cameraViews, mapAlong, mapTo } from "./geometry-morph";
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

/** Where along the camera's way the drawings trade places: the last sliver, since a zoom on a log scale keeps the new
 * drawing sliding for its final moments, and its edge must not show over the old one while it does. */
const HANDOVER = 0.999;

/**
 * How far the new drawing has faded in at `progress` of the camera's way, and so how far the old one has faded out. They
 * trade places only over the last few percent, when both sit in the same place (earlier, the new drawing's edge would
 * show as a step across the old one): until then the drawing that leads is whole and opaque, so the chart reads as
 * one picture zooming, never one deleted and another generated.
 */
export function crossFade(progress: number): { readonly arriving: number; readonly leaving: number } {
  const arriving = smooth((progress - HANDOVER) / (1 - HANDOVER));
  return { arriving, leaving: 1 - arriving };
}

/** The time a view spans, which decides which of two drawings is the whole picture that the other is a part of. */
function span(view: ChartView): number {
  return view.time[1] - view.time[0];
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
  const frameAt = (offset: number, map: MorphTransform): Keyframe => ({
    offset,
    transform: matrix(map),
    "--camera-x": String(map.scaleX),
    "--camera-y": String(map.scaleY),
    ...(fade === null ? {} : { opacity: String(crossFade(offset)[fade]) }),
  });
  const frames = views.map((view, index) => frameAt(index / last, mapTo(drawing, view)));
  // The fade has its own keyframe where it starts, on the straight line the animation draws between its neighbours, so
  // it changes nothing about where the drawing is.
  const before = views.at(-2);
  const end = views.at(-1);
  if (fade === null || before === undefined || end === undefined) return frames;
  const from = mapTo(drawing, before);
  const to = mapTo(drawing, end);
  const share = (HANDOVER - (last - 1) / last) * last;
  const mix = (a: number, b: number): number => a + (b - a) * share;
  const start = frameAt(HANDOVER, {
    scaleX: mix(from.scaleX, to.scaleX),
    scaleY: mix(from.scaleY, to.scaleY),
    translateX: mix(from.translateX, to.translateX),
    translateY: mix(from.translateY, to.translateY),
  });
  return [...frames.slice(0, -1), start, frames[frames.length - 1] as Keyframe];
}

/** Gives each id in a copy a name of its own and points the copy's paint at it, so no id repeats the layer's. */
function renameIds(copy: Element): void {
  const renamed = [...copy.querySelectorAll("[id]")].map((element) => {
    const from = element.id;
    element.id = `${from}-copy`;
    return from;
  });
  if (renamed.length === 0) return;
  for (const element of copy.querySelectorAll("[style]")) {
    let style = element.getAttribute("style") ?? "";
    for (const id of renamed)
      for (const end of [")", '"', "'"]) style = style.split(`#${id}${end}`).join(`#${id}-copy${end}`);
    element.setAttribute("style", style);
  }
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
  /** The foot of the plot, where the fills fade out, in the chart's coordinates. */
  readonly foot: number;
  readonly timing: MotionTiming;
}): Flight | null {
  const { motion, node, frame, ghost, from, to } = options;
  const views = cameraViews(from, to);
  // The drawing that spans more time holds the other's data, so it leads, opaque from the first frame to the last. Zooming
  // out that is the new one, which starts exactly where the old one was and needs no copy of it. Zooming in it is the old
  // one, which flies to the new view while the new one, a part of it, only takes over at the end.
  const oldLeads = ghost !== null && options.ghostDrawing !== null && span(options.ghostDrawing) > span(to);
  const copy = oldLeads ? ghost : null;
  // Ends the flight once: a flight ended by a newer one must not undo the newer one's attributes when its animation's
  // `finished` settles a moment later.
  let over = false;
  const holds: { held: HeldFade | null; drawing: ChartView }[] = [];
  const finish = (): void => {
    if (over) return;
    over = true;
    node.removeAttribute("data-morphing");
    frame?.removeAttribute("clip-path");
    ghost?.remove();
    for (const { held } of holds) held?.release();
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
    motion.play(copy, cameraFrames(views, options.ghostDrawing, "leaving"), options.timing);
  }
  const animation = motion.play(node, cameraFrames(views, to, copy === null ? null : "arriving"), options.timing);
  if (animation === null) {
    finish();
    return null;
  }
  // The fills' fades follow the camera, frame by frame, so each fades out where the settled chart's does.
  holds.push({ held: holdFillFade(node, options.foot), drawing: to });
  if (copy !== null && options.ghostDrawing !== null) {
    holds.push({ held: holdFillFade(copy, options.foot), drawing: options.ghostDrawing });
  }
  const lay = (): void => {
    const progress = animation.effect?.getComputedTiming().progress ?? 0;
    for (const { held, drawing } of holds) held?.follow(mapAlong(views, drawing, progress));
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
