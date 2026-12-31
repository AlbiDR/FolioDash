import type { Motion, MotionTiming } from "../../../shared/motion/animate";
import { type ChartView, mapTo } from "./geometry-morph";

/**
 * The axes of the monthly bars under the period zoom. The bars move as a camera (bar-morph.ts); their tick labels and guides ride the
 * same views, so a label sits at the value or date it names on every frame: a tick that exists before and after just
 * moves, one that only the old axis had fades out as it leaves, one that only the new axis has fades in as it arrives.
 * Only transforms and opacity move; a tick is translated, never scaled, so its text keeps its size. The settled axes
 * are the exact ones the chart computed for the new period.
 */

/** The share of the camera's way over which an old tick fades out and a new one fades in. */
const FADE = 0.6;

const smooth = (value: number): number => {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped * clamped * (3 - 2 * clamped);
};

/** Which way a tick moves: value ticks sit at a height, date labels at a place along the plot. */
export type TickAxis = "x" | "y";

/** How far a tick sits from its home on each view of the camera: where that drawing's map puts it. */
export function tickOffsets(views: readonly ChartView[], drawing: ChartView, home: number, axis: TickAxis): number[] {
  return views.map((view) => {
    const map = mapTo(drawing, view);
    return axis === "y" ? map.scaleY * home + map.translateY - home : map.scaleX * home + map.translateX - home;
  });
}

/**
 * The keyframes of a tick whose home is `home` in `drawing`: its offset from home along each view of the camera, which
 * is where that drawing's map puts it. `fade` also fades it, out over the first part of the way or in over the last, from
 * the opacity `seen` it is drawn at: whole or absent, or in between when an earlier flight was fading it.
 */
export function tickFrames(
  views: readonly ChartView[],
  drawing: ChartView,
  home: number,
  axis: TickAxis,
  fade: "arriving" | "leaving" | null,
  seen: number = fade === "arriving" ? 0 : 1,
): Keyframe[] {
  const last = Math.max(1, views.length - 1);
  const moves = tickOffsets(views, drawing, home, axis);
  return views.map((_, index) => {
    const offset = index / last;
    const moved = moves[index] ?? 0;
    const shift = `${moved.toFixed(3)}px`;
    const opacity =
      fade === null
        ? null
        : fade === "leaving"
          ? seen * (1 - smooth(offset / FADE))
          : seen + (1 - seen) * smooth((offset - (1 - FADE)) / FADE);
    return {
      offset,
      transform: axis === "y" ? `translate(0px, ${shift})` : `translate(${shift}, 0px)`,
      ...(opacity === null ? {} : { opacity: String(opacity) }),
    };
  });
}

/** The opacity these evenly spaced keyframes draw at `progress`, between two of them as the browser draws it. */
export function opacityAlong(frames: readonly Keyframe[], progress: number): number {
  const at = Math.min(Math.max(progress, 0), 1) * Math.max(0, frames.length - 1);
  const index = Math.floor(at);
  const start = Number(frames[index]?.opacity ?? 1);
  const end = Number(frames[index + 1]?.opacity ?? start);
  return start + (end - start) * (at - index);
}

/** The live axes and their copies from before the period changed, taken while they were still on screen. */
export interface AxisGroups {
  readonly value: SVGGElement | null;
  readonly time: SVGGElement | null;
}

/** A copy of a tick that is fading out, and the drawing its home is a place in. */
export interface LeavingTick {
  readonly element: SVGElement;
  readonly drawing: ChartView;
}

/** The ticks of one axis as a flight draws them: the opacity of each, and the copies that are still fading out. */
export interface TicksDrawn {
  readonly opacity: ReadonlyMap<string, number>;
  readonly leaving: ReadonlyMap<string, LeavingTick>;
}

/** Both axes as a flight draws them, for the flight that takes over from it. */
export interface AxesDrawn {
  readonly value: TicksDrawn;
  readonly time: TicksDrawn;
}

/** The same ticks with the drawings of the leaving ones placed by `place`, for a drawing that counts time anew. */
export function placeLeaving(drawn: AxesDrawn, place: (drawing: ChartView) => ChartView): AxesDrawn {
  const placed = ({ opacity, leaving }: TicksDrawn): TicksDrawn => ({
    opacity,
    leaving: new Map([...leaving].map(([name, tick]) => [name, { ...tick, drawing: place(tick.drawing) }])),
  });
  return { value: placed(drawn.value), time: placed(drawn.time) };
}

/**
 * An axis flight in progress: what it draws now, the way to drop the copies of the old axes at once (privacy), and to
 * end it now. Read `drawn` before `end`, which stops the animations it is read from.
 */
export interface AxisFlight {
  readonly drawn: () => AxesDrawn;
  readonly dropGhosts: () => void;
  readonly end: () => void;
}

const SVG = "http://www.w3.org/2000/svg";
/** How far past the plot's top and bottom the value axis shows, so a label on the plot's edge is whole. */
const BAND = 10;

/** The ticks a group shows. A label that is hidden because it would collide is not on the axis: it fades like one that is absent. */
function ticksOf(group: SVGGElement | null, selector: string, key: string): Map<string, SVGElement> {
  const found = new Map<string, SVGElement>();
  group?.querySelectorAll<SVGElement>(selector).forEach((element) => {
    const name = element.getAttribute(key);
    if (name !== null && element.getAttribute("visibility") !== "hidden") found.set(name, element);
  });
  return found;
}

function clipTo(
  svg: SVGSVGElement,
  id: string,
  rect: { x: number; y: number; width: number; height: number },
): SVGElement {
  const clip = document.createElementNS(SVG, "clipPath");
  clip.setAttribute("id", id);
  const shape = document.createElementNS(SVG, "rect");
  for (const [name, value] of Object.entries(rect)) shape.setAttribute(name, String(value));
  clip.appendChild(shape);
  svg.appendChild(clip);
  return clip;
}

/** A tick in motion: its animation and keyframes, and for a copy that fades out, what the next flight needs of it. */
interface FlyingTick {
  readonly name: string;
  readonly animation: Animation;
  readonly frames: readonly Keyframe[];
  readonly leaving: LeavingTick | null;
}

function ticksDrawn(ticks: readonly FlyingTick[]): TicksDrawn {
  const opacity = new Map<string, number>();
  const leaving = new Map<string, LeavingTick>();
  for (const tick of ticks) {
    opacity.set(tick.name, opacityAlong(tick.frames, tick.animation.effect?.getComputedTiming().progress ?? 1));
    if (tick.leaving !== null) leaving.set(tick.name, tick.leaving);
  }
  return { opacity, leaving };
}

/**
 * Flies the axes along the camera. `ghost` holds copies of the old axes (taken before the render replaced them), `live`
 * the new ones; `drawn` is the drawing the old ones were placed in and `to` the new one. `seen` is what the flight this
 * one interrupts was drawing: a tick goes on from that opacity, and a copy still fading out goes on fading out. Returns
 * null when nothing moved.
 */
export function flyAxes(options: {
  readonly motion: Motion;
  readonly live: AxisGroups;
  readonly ghost: AxisGroups;
  readonly views: readonly ChartView[];
  readonly drawn: ChartView;
  readonly to: ChartView;
  readonly id: string;
  readonly timing: MotionTiming;
  readonly seen: AxesDrawn | null;
  /** Keep no copy of the old value labels: they may hold amounts the chart now hides. */
  readonly dropValueGhost: boolean;
}): AxisFlight | null {
  const { motion, live, ghost, views, drawn, to, id, timing, seen } = options;
  const svg = (live.value ?? live.time)?.ownerSVGElement ?? null;
  if (svg === null) {
    ghost.value?.remove();
    ghost.time?.remove();
    return null;
  }
  const extras: Element[] = [];
  const moving: Element[] = [];
  const flying: Record<keyof AxisGroups, FlyingTick[]> = { value: [], time: [] };
  const plot = to.plot;
  const width = svg.viewBox.baseVal.width > 0 ? svg.viewBox.baseVal.width : plot.left + plot.width;
  const height = svg.viewBox.baseVal.height > 0 ? svg.viewBox.baseVal.height : plot.top + plot.height;
  const dropGhosts = (): void => {
    for (const which of ["value", "time"] as const) flying[which] = flying[which].filter(({ leaving }) => !leaving);
    for (const copy of [ghost.value, ghost.time]) {
      if (copy === null) continue;
      copy.querySelectorAll("*").forEach((element) => {
        motion.stop(element);
      });
      copy.remove();
    }
  };

  const fly = (
    which: keyof AxisGroups,
    group: SVGGElement | null,
    copy: SVGGElement | null,
    selector: string,
    key: string,
    home: string,
    axis: TickAxis,
    clipId: string,
    rect: { x: number; y: number; width: number; height: number },
  ): void => {
    if (group === null) return;
    const now = ticksOf(group, selector, key);
    const before = ticksOf(copy, selector, key);
    const opacityOf = (name: string): number => seen?.[which].opacity.get(name) ?? (before.has(name) ? 1 : 0);
    const play = (name: string, element: SVGElement, frames: Keyframe[], leaving: LeavingTick | null): void => {
      moving.push(element);
      const animation = motion.play(element, frames, timing);
      if (animation !== null) flying[which].push({ name, animation, frames, leaving });
    };
    const leavers = new Map<string, LeavingTick>();
    extras.push(clipTo(svg, clipId, rect));
    for (const target of [group, copy]) target?.setAttribute("clip-path", `url(#${clipId})`);
    if (copy !== null) {
      copy.classList.add("camera-ghost");
      copy.setAttribute("aria-hidden", "true");
      copy.setAttribute("pointer-events", "none");
      // The copy borrows the live guides' gradient, so no id is repeated in the page.
      copy.querySelectorAll("defs").forEach((defs) => {
        defs.remove();
      });
      // A tick the new axis also has is one element, the live one, moving; the copy keeps only what is leaving.
      for (const [name, element] of before) {
        if (now.has(name)) element.remove();
        else leavers.set(name, { element, drawing: drawn });
      }
      // What was still fading out goes on doing so, unless the new axis has it again.
      for (const [name, tick] of seen?.[which].leaving ?? []) {
        if (now.has(name) || leavers.has(name)) continue;
        copy.appendChild(tick.element);
        leavers.set(name, tick);
      }
      group.parentNode?.insertBefore(copy, group);
    }
    for (const [name, element] of now) {
      const at = Number(element.getAttribute(home));
      if (!Number.isFinite(at)) continue;
      const opacity = opacityOf(name);
      play(name, element, tickFrames(views, to, at, axis, opacity === 1 ? null : "arriving", opacity), null);
    }
    for (const [name, tick] of leavers) {
      const { element, drawing } = tick;
      const at = Number(element.getAttribute(home));
      const opacity = opacityOf(name);
      // A label that never comes within its band, or that is not drawn anyway, needs no motion and no copy.
      const [low, high] = axis === "y" ? [rect.y, rect.y + rect.height] : [rect.x, rect.x + rect.width];
      if (
        !Number.isFinite(at) ||
        opacity === 0 ||
        !tickOffsets(views, drawing, at, axis).some((moved) => at + moved >= low && at + moved <= high)
      ) {
        element.remove();
        continue;
      }
      play(name, element, tickFrames(views, drawing, at, axis, "leaving", opacity), tick);
    }
  };

  if (options.dropValueGhost) ghost.value?.remove();
  const valueCopy = options.dropValueGhost ? null : ghost.value;
  fly("value", live.value, valueCopy, ":scope > g[data-tick]", "data-tick", "data-y", "y", `${id}-axis-value`, {
    x: 0,
    y: plot.top - BAND,
    width,
    height: plot.height + 2 * BAND,
  });
  fly("time", live.time, ghost.time, ":scope > text[data-axis-key]", "data-axis-key", "x", "x", `${id}-axis-time`, {
    x: plot.left - BAND,
    y: 0,
    width: plot.width + 2 * BAND,
    height,
  });

  let over = false;
  const end = (): void => {
    if (over) return;
    over = true;
    for (const element of moving) motion.stop(element);
    for (const group of [live.value, live.time]) group?.removeAttribute("clip-path");
    for (const copy of [ghost.value, ghost.time]) copy?.remove();
    for (const element of extras) element.remove();
  };
  return {
    drawn: () => ({ value: ticksDrawn(flying.value), time: ticksDrawn(flying.time) }),
    dropGhosts,
    end,
  };
}
