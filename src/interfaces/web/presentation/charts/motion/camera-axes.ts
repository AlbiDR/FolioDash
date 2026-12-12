import type { Motion, MotionTiming } from "../../../shared/motion/animate";
import { type ChartView, mapTo } from "./geometry-morph";

/**
 * The axes under the period zoom. The drawing moves as a camera (camera-flight.ts); its tick labels and guides ride the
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
 * is where that drawing's map puts it. `fade` also fades it, out over the first part of the way or in over the last.
 */
export function tickFrames(
  views: readonly ChartView[],
  drawing: ChartView,
  home: number,
  axis: TickAxis,
  fade: "arriving" | "leaving" | null,
): Keyframe[] {
  const last = Math.max(1, views.length - 1);
  const moves = tickOffsets(views, drawing, home, axis);
  return views.map((_, index) => {
    const offset = index / last;
    const moved = moves[index] ?? 0;
    const shift = `${moved.toFixed(3)}px`;
    const opacity =
      fade === null ? null : fade === "leaving" ? 1 - smooth(offset / FADE) : smooth((offset - (1 - FADE)) / FADE);
    return {
      offset,
      transform: axis === "y" ? `translate(0px, ${shift})` : `translate(${shift}, 0px)`,
      ...(opacity === null ? {} : { opacity: String(opacity) }),
    };
  });
}

/** The live axes and their copies from before the period changed, taken while they were still on screen. */
export interface AxisGroups {
  readonly value: SVGGElement | null;
  readonly time: SVGGElement | null;
}

/** An axis flight in progress: the way to drop the copies of the old axes at once (privacy), and to end it now. */
export interface AxisFlight {
  readonly dropGhosts: () => void;
  readonly end: () => void;
}

const SVG = "http://www.w3.org/2000/svg";
/** How far past the plot's top and bottom the value axis shows, so a label on the plot's edge is whole. */
const BAND = 10;

function ticksOf(group: SVGGElement | null, selector: string, key: string): Map<string, SVGElement> {
  const found = new Map<string, SVGElement>();
  group?.querySelectorAll<SVGElement>(selector).forEach((element) => {
    const name = element.getAttribute(key);
    if (name !== null) found.set(name, element);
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

/**
 * Flies the axes along the camera. `ghost` holds copies of the old axes (taken before the render replaced them), `live`
 * the new ones; `drawn` is the drawing the old ones were placed in and `to` the new one. Returns null when nothing moved.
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
  /** Keep no copy of the old value labels: they may hold amounts the chart now hides. */
  readonly dropValueGhost: boolean;
}): AxisFlight | null {
  const { motion, live, ghost, views, drawn, to, id, timing } = options;
  const svg = (live.value ?? live.time)?.ownerSVGElement ?? null;
  if (svg === null) {
    ghost.value?.remove();
    ghost.time?.remove();
    return null;
  }
  const extras: Element[] = [];
  const moving: Element[] = [];
  const plot = to.plot;
  const width = svg.viewBox.baseVal.width > 0 ? svg.viewBox.baseVal.width : plot.left + plot.width;
  const height = svg.viewBox.baseVal.height > 0 ? svg.viewBox.baseVal.height : plot.top + plot.height;
  const dropGhosts = (): void => {
    for (const copy of [ghost.value, ghost.time]) {
      if (copy === null) continue;
      copy.querySelectorAll("*").forEach((element) => {
        motion.stop(element);
      });
      copy.remove();
    }
  };

  const fly = (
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
      for (const [name, element] of before) if (now.has(name)) element.remove();
      group.parentNode?.insertBefore(copy, group);
    }
    for (const [name, element] of now) {
      const at = Number(element.getAttribute(home));
      if (!Number.isFinite(at) || element.getAttribute("visibility") === "hidden") continue;
      moving.push(element);
      motion.play(element, tickFrames(views, to, at, axis, before.has(name) ? null : "arriving"), timing);
    }
    for (const [name, element] of before) {
      if (now.has(name)) continue;
      const at = Number(element.getAttribute(home));
      const frames = tickFrames(views, drawn, at, axis, "leaving");
      // A label that never comes within its band, or that is hidden anyway, needs no motion and no copy.
      const [low, high] = axis === "y" ? [rect.y, rect.y + rect.height] : [rect.x, rect.x + rect.width];
      if (
        !Number.isFinite(at) ||
        element.getAttribute("visibility") === "hidden" ||
        !tickOffsets(views, drawn, at, axis).some((moved) => at + moved >= low && at + moved <= high)
      ) {
        element.remove();
        continue;
      }
      moving.push(element);
      motion.play(element, frames, timing);
    }
  };

  if (options.dropValueGhost) ghost.value?.remove();
  const valueCopy = options.dropValueGhost ? null : ghost.value;
  fly(live.value, valueCopy, ":scope > g[data-tick]", "data-tick", "data-y", "y", `${id}-axis-value`, {
    x: 0,
    y: plot.top - BAND,
    width,
    height: plot.height + 2 * BAND,
  });
  fly(live.time, ghost.time, ":scope > text[data-axis-key]", "data-axis-key", "x", "x", `${id}-axis-time`, {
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
  return { dropGhosts, end };
}
