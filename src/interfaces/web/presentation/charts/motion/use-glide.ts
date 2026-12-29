import type { RefObject } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { createMotion, timingFrom } from "../../../shared/motion/animate";

/** A laid-out position in the element's own coordinate unit: user units for SVG, pixels for HTML. */
export interface GlidePosition {
  readonly x: number;
  readonly y: number;
}

const REST: GlidePosition = { x: 0, y: 0 };
/** A shift smaller than this is not worth drawing. It is far below a pixel in either unit. */
const NEGLIGIBLE = 0.01;
/**
 * Moves closer together than this, in milliseconds, are one continuous movement, such as a pointer reading a filled line
 * day by day. About three frames: a glide restarted that often never draws a frame of its own and the drawing stalls.
 */
export const CONTINUOUS_MS = 50;

/** Whether a move follows the previous one closely enough to be drawn in place rather than glided. */
export function continuous(previousMove: number, now: number): boolean {
  return now - previousMove < CONTINUOUS_MS;
}

/**
 * The offset that draws an element where it was while it is already laid out where it is now. Animating it to zero
 * glides the element across without ever moving its real position. `carried` is how far a glide still running has
 * got, so a new glide starts from where the element is drawn at this moment. Null when nothing would visibly move.
 */
export function glideOffset(
  previous: GlidePosition,
  next: GlidePosition,
  carried: GlidePosition = REST,
): GlidePosition | null {
  const x = previous.x - next.x + carried.x;
  const y = previous.y - next.y + carried.y;
  return Math.abs(x) < NEGLIGIBLE && Math.abs(y) < NEGLIGIBLE ? null : { x, y };
}

/** Whether two laid-out positions are the same place. */
export function samePosition(left: GlidePosition, right: GlidePosition): boolean {
  return Math.abs(left.x - right.x) < NEGLIGIBLE && Math.abs(left.y - right.y) < NEGLIGIBLE;
}

/** A glide this hook started: the animation and the offset it started from. */
interface Running {
  readonly animation: Animation;
  readonly from: GlidePosition;
}

/**
 * How far a running glide has still to go, from its own timing: the offset it started from, scaled by the eased share
 * left. Reading the element's computed transform or its animations instead flushes the page's style on every move of
 * a pointer, and the drawing then waits for it.
 */
export function remainingOffset(from: GlidePosition, progress: number | null | undefined): GlidePosition {
  if (progress == null) return REST;
  const left = 1 - progress;
  return { x: from.x * left, y: from.y * left };
}

function carriedOffset(glide: Running | null): GlidePosition {
  if (glide === null || glide.animation.playState !== "running") return REST;
  return remainingOffset(glide.from, glide.animation.effect?.getComputedTiming().progress);
}

/**
 * The size the element's plot is drawn at, as one comparable value. An SVG chart redraws its viewBox at its measured
 * width and height, so the attribute tells a redraw at a new size without laying out the page. An HTML element has just
 * been measured by its caller, so reading its parent's size costs no further layout. Height counts as well as width:
 * a chart that fills its card takes its new height a frame after its new width, which moves what sits on it again.
 */
function plotSize(node: Element): string | null {
  if (node instanceof SVGElement) {
    const box = node.ownerSVGElement?.viewBox.baseVal;
    return box === undefined ? null : `${String(box.width)}x${String(box.height)}`;
  }
  const parent = node.parentElement;
  return parent === null ? null : `${String(parent.clientWidth)}x${String(parent.clientHeight)}`;
}

/**
 * Glides an element from the place it was drawn to the place it now sits. Only presentation moves: the element is
 * always laid out at its exact position, so the settled drawing, its attributes and its measured bounds are those of
 * the unanimated chart. Reduced motion, a first appearance and an element that has not moved all draw at once. During a
 * continuous movement each new place is drawn at once, while a glide already running eases out what is left of it.
 * `measure` reads the element's laid-out position after each render. `clock` names the time and the curve, for a mark
 * that moves together with parts that have another clock than a chart's.
 */
export function useGlide(
  ref: RefObject<Element | null>,
  measure: (node: Element) => GlidePosition | null,
  constrain?: (node: Element, next: GlidePosition, offset: GlidePosition, carried: GlidePosition) => GlidePosition,
  clock: readonly [duration: string, easing: string] = ["--duration-medium", "--ease-smooth"],
): void {
  const [motion] = useState(() => createMotion());
  const last = useRef<GlidePosition | null>(null);
  const moved = useRef(Number.NEGATIVE_INFINITY);
  const frameSize = useRef<string | null>(null);
  const glide = useRef<Running | null>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    const next = node === null ? null : measure(node);
    const previous = last.current;
    last.current = next;
    // The plot it sits in changed size, as while the sidebar glides, the window resizes or a filled chart takes its new
    // height: the chart is redrawn at each size, so the element is drawn at its new place at once instead of gliding
    // behind the resize.
    const size = node === null ? null : plotSize(node);
    const resized = frameSize.current !== null && size !== frameSize.current;
    frameSize.current = size;
    if (node !== null && resized) {
      motion.stop(node);
      glide.current = null;
      return;
    }
    if (node === null || next === null || previous === null) return;
    if (samePosition(previous, next) && constrain === undefined) return;
    let following = false;
    if (!samePosition(previous, next)) {
      const now = performance.now();
      following = continuous(moved.current, now);
      moved.current = now;
    }
    const carried = carriedOffset(glide.current);
    // During a continuous movement the element is drawn at its new place at once: only what a running glide has left
    // carries on. Restarting the glide with each move would hold the drawing still behind the pointer.
    const offset = following ? carried : glideOffset(previous, next, carried);
    if (offset === null) return;
    const from = constrain?.(node, next, offset, carried) ?? offset;
    if (samePosition(from, REST)) {
      motion.stop(node);
      glide.current = null;
      return;
    }
    if ((following || samePosition(previous, next)) && samePosition(from, carried)) return;
    // The tokens are read only when a glide starts, never on a move drawn in place.
    const animation = motion.play(
      node,
      [{ transform: `translate(${String(from.x)}px, ${String(from.y)}px)` }, { transform: "translate(0px, 0px)" }],
      timingFrom(getComputedStyle(node), ...clock),
    );
    glide.current = animation === null ? null : { animation, from };
  });
  useLayoutEffect(
    () => () => {
      if (ref.current !== null) motion.stop(ref.current);
    },
    [motion, ref],
  );
}
