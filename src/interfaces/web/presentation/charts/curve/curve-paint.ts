import { areaShade, sideStops, STRONGEST } from "../plot/area-shade";
import { drawShade, lowerShade, planTrial, raiseShade, type ShadeStand } from "../plot/moving-shade";
import { CHECKPOINT_REACH, diamond, DOT_KINDS, type DotKind, type DotSize } from "../plot/chart-marks";
import { round } from "../line-chart-geometry";
import { type ChartView, placedIn } from "../motion/chart-view";
import { curveStrength, drawCurve, drawInvested } from "./curve-drawing";
import { STOPS } from "../estimate/line-strength";
import { curveValue, type DailyCurve, mixedCurve } from "./daily-curve";

/** A point of the chosen step, drawn as a dot on the line. */
export interface Dot {
  readonly time: number;
  readonly value: number;
  readonly kind: DotKind;
}

/** One line of a chart: a value line, or the net invested that belongs to it. */
export interface CurveLine {
  /** The series it draws. */
  readonly id: string;
  readonly curve: DailyCurve;
  readonly shows: "value" | "invested";
  readonly dots: readonly Dot[];
}

/** Everything a chart draws from its curves. */
export interface CurveScene {
  readonly lines: readonly CurveLine[];
  readonly sizes: Readonly<Record<DotKind, DotSize>>;
  /** The lowest value drawn, where the axis starts at zero whatever the lines do. */
  readonly floor?: number | undefined;
}

/** Dots that are in both drawings of a change, only in the new one, or only in the old one. */
export type DotGroup = "stay" | "come" | "leave";
export const DOT_GROUPS: readonly DotGroup[] = ["leave", "stay", "come"];

const written = new WeakMap<Element, Map<string, string>>();

/** Writes an attribute only when it says something new: much of a drawing is the same from one frame to the next. */
function put(node: Element | null | undefined, name: string, value: string): void {
  if (node == null) return;
  const known = written.get(node) ?? new Map<string, string>();
  if (known.size === 0) written.set(node, known);
  if (known.get(name) === value) return;
  known.set(name, value);
  node.setAttribute(name, value);
}

/** The elements of one line. */
interface LineParts {
  readonly line: Element | null;
  readonly dots: ReadonlyMap<string, Element>;
  readonly dotGroups: ReadonlyMap<string, Element>;
}

/** The elements of a drawing, looked up once for each layer that is rendered. */
export interface CurveParts {
  readonly root: Element;
  readonly lines: ReadonlyMap<string, LineParts>;
  readonly strength: Element | null;
  readonly strengthStops: readonly Element[];
  readonly layers: readonly Element[];
  readonly cut: Element | null;
  readonly fill: Element | null;
  readonly fade: Element | null;
  readonly fadeStops: readonly Element[];
}

export function curveParts(root: Element): CurveParts {
  const all = (query: string): readonly Element[] => [...root.querySelectorAll(query)];
  const named = (within: Element, attribute: string): ReadonlyMap<string, Element> =>
    new Map(
      [...within.querySelectorAll(`[${attribute}]`)].map((node) => [node.getAttribute(attribute) as string, node]),
    );
  return {
    root,
    lines: new Map(
      [...named(root, "data-series")].map(([id, series]) => [
        id,
        {
          line: series.querySelector("[data-curve]"),
          dots: named(series, "data-dot"),
          dotGroups: named(series, "data-dots"),
        },
      ]),
    ),
    strength: root.querySelector(".chart-line-strength"),
    strengthStops: all(".chart-line-strength > stop"),
    layers: all(".area-layer"),
    cut: root.querySelector(".area-cut"),
    fill: root.querySelector(".area-fill"),
    fade: root.querySelector(".chart-area-fade"),
    fadeStops: all(".chart-area-fade > stop"),
  };
}

/**
 * One touch of a round pen as wide as the dot. Measured on 2,000 moving dots with Chrome slowed four times, it takes 60%
 * less work than the outline of a circle. The hundredth of a pixel keeps WebKit from drawing each touch as a shape of its own.
 */
export const touch = (x: number, y: number): string => `M${x.toFixed(2)},${y.toFixed(2)}h.01`;

export const circle = (x: number, y: number, r: number): string => {
  const across = (r * 2).toFixed(2);
  const reach = `${r.toFixed(2)},${r.toFixed(2)}`;
  return `M${(x - r).toFixed(2)},${y.toFixed(2)}a${reach} 0 1,0 ${across},0a${reach} 0 1,0 -${across},0`;
};

/** How far outside the plot a mark is gone. */
const GONE = 8;

/** How much of its size a mark has: whole on the plot, and shrinking away just outside it instead of being cut there. */
export function sizeAt(x: number, { plot }: ChartView): number {
  const outside = Math.max(plot.left - x, x - plot.left - plot.width, 0);
  return Math.max(0, 1 - Math.max(0, outside - 0.01) / GONE);
}

/** A change of period under way: what was drawn before it, and how far it is, from 0 to 1. */
export interface Change {
  readonly before: CurveScene;
  readonly share: number;
}

/** The scene halfway through a change: the new one, each line on its way from where the old one had it. */
export function mixedScene(from: CurveScene, to: CurveScene, share: number): CurveScene {
  const before = new Map(from.lines.map(({ id, curve }) => [id, curve]));
  const made = new Map<DailyCurve, DailyCurve>();
  const lines = to.lines.map((line) => {
    const old = before.get(line.id) ?? line.curve;
    // A value line and its net invested are of one curve, which is mixed once.
    const curve = made.get(line.curve) ?? mixedCurve(old, line.curve, share);
    made.set(line.curve, curve);
    return { ...line, curve };
  });
  return lines.every(({ curve }, index) => curve === to.lines[index]?.curve) ? to : { ...to, lines };
}

type DotGroups = Readonly<Record<DotGroup, readonly Dot[]>>;
/** The groups of a line's dots, which are the same on every frame of a change. */
const grouped = new WeakMap<readonly Dot[], { readonly before: readonly Dot[]; readonly groups: DotGroups }>();

export function dotGroups(dots: readonly Dot[], before: readonly Dot[]): DotGroups {
  const known = grouped.get(dots);
  if (known?.before === before) return known.groups;
  const own = new Set(dots.map(({ time }) => time));
  const old = before === dots ? own : new Set(before.map(({ time }) => time));
  const groups = {
    stay: dots.filter(({ time }) => old.has(time)),
    come: dots.filter(({ time }) => !old.has(time)),
    leave: before.filter(({ time }) => !own.has(time)),
  };
  grouped.set(dots, { before, groups });
  return groups;
}

/**
 * Two dots of one kind closer than this, in pixels, are one to the eye: the second would only be painted over the first.
 * It keeps the work of a chart to what its width can show, however many days it has.
 */
const SAME_PLACE = 0.5;

/** The dots of a group as a view shows them, by kind, each with how much of its size it has. */
export function placedDots(
  dots: readonly Dot[],
  curve: DailyCurve,
  view: ChartView,
  moving: boolean,
): Readonly<Record<DotKind, readonly { readonly x: number; readonly y: number; readonly size: number }[]>> {
  const { x, y } = placedIn(view);
  const placed: Record<DotKind, { x: number; y: number; size: number }[]> = { estimate: [], market: [], statement: [] };
  for (const { time, value, kind } of dots) {
    const across = x(time);
    const size = sizeAt(across, view);
    if (size === 0) continue;
    // While the line changes shape its points stay on it.
    const down = y(moving ? (curveValue(curve, time) ?? value) : value);
    const last = placed[kind].at(-1);
    if (last !== undefined && Math.hypot(across - last.x, down - last.y) < SAME_PLACE) continue;
    placed[kind].push({ x: across, y: down, size });
  }
  return placed;
}

function paintDots(
  parts: LineParts,
  { id, dots, curve }: CurveLine,
  sizes: CurveScene["sizes"],
  view: ChartView,
  change: Change | null,
): void {
  if (parts.dots.size === 0) return;
  const before = change === null ? dots : (change.before.lines.find((line) => line.id === id)?.dots ?? []);
  const groups = dotGroups(dots, before);
  const share = change?.share ?? 1;
  const strength = { stay: 1, come: share, leave: 1 - share };
  const passing: Record<DotKind, string> = { estimate: "", market: "", statement: "" };
  for (const group of DOT_GROUPS) {
    const paths: Record<DotKind, string> = { estimate: "", market: "", statement: "" };
    const placed = placedDots(groups[group], curve, view, change !== null);
    for (const kind of DOT_KINDS) {
      for (const { x, y, size } of placed[kind]) {
        // A dot that shrinks away past an edge has a size of its own, which a pen has not.
        if (size === 1) paths[kind] += touch(x, y);
        else passing[kind] += circle(x, y, sizes[kind].radius * size * strength[group]);
      }
      const { radius, edge } = sizes[kind];
      for (const [part, width] of [
        ["edge", radius * 2 + edge],
        ["fill", radius * 2 - edge],
      ] as const) {
        const pen = parts.dots.get(`${group}-${kind}-${part}`);
        put(pen, "d", paths[kind]);
        put(pen, "stroke-width", width.toFixed(2));
      }
    }
    put(parts.dotGroups.get(group), "opacity", strength[group].toFixed(3));
  }
  for (const kind of DOT_KINDS) {
    const path = parts.dots.get(`passing-${kind}`);
    put(path, "d", passing[kind]);
    put(path, "stroke-width", sizes[kind].edge.toFixed(2));
  }
}

/** The canvas in place of the shading, for each chart whose view is moving. */
const raised = new WeakMap<Element, ShadeStand>();

function paintShading(parts: CurveParts, drawing: ReturnType<typeof drawCurve>, foot: number, moving: boolean): void {
  const { root } = parts;
  if (parts.fill === null) return;
  const shade = areaShade(drawing.areas, drawing.shape, foot);
  const stand = raised.get(root) ?? (moving ? raiseShade(root) : null);
  if (moving && stand !== null) {
    raised.set(root, stand);
    const { context, color, size } = stand;
    if (shade === null) context.clearRect(0, 0, size.width, size.height);
    else drawShade(context, { shade, line: drawing.line, color }, size.width, size.height);
    return;
  }
  if (stand !== null) lowerShade(stand);
  raised.delete(root);
  if (!moving) planTrial();
  parts.layers.forEach((layer, index) => {
    put(layer, "d", shade?.layers[index] ?? "");
  });
  put(parts.cut, "d", drawing.line);
  put(parts.fill, "d", shade?.fills.join("") ?? "");
  if (shade === null) return;
  put(parts.fade, "x1", shade.start.toFixed(2));
  put(parts.fade, "x2", shade.end.toFixed(2));
  sideStops(shade.side).forEach(([offset, opacity], index) => {
    put(parts.fadeStops[index], "offset", offset.toFixed(4));
    put(parts.fadeStops[index], "stop-opacity", (opacity * STRONGEST).toFixed(4));
  });
}

/** What the lines of a drawing were last drawn from: while it is the same, only the dots can have changed. */
const drawnFrom = new WeakMap<
  CurveParts,
  {
    readonly scene: CurveScene;
    readonly view: string;
    readonly moving: boolean;
  }
>();

/** Draws a scene in a view, at rest and on every frame of a change, where only the shading is laid another way. */
export function paintCurve(parts: CurveParts, scene: CurveScene, view: ChartView, change: Change | null): void {
  const { plot } = view;
  const place = JSON.stringify(view);
  const moving = change !== null;
  const before = drawnFrom.get(parts);
  if (before?.scene === scene && before.view === place && before.moving === moving) {
    for (const line of scene.lines) {
      const own = parts.lines.get(line.id);
      if (own !== undefined && line.shows === "value") paintDots(own, line, scene.sizes, view, change);
    }
    return;
  }
  drawnFrom.set(parts, { scene, view: place, moving });
  let first: CurveLine | null = null;
  for (const line of scene.lines) {
    const own = parts.lines.get(line.id);
    if (own === undefined) continue;
    if (line.shows === "invested") {
      put(own.line, "d", drawInvested(line.curve, view, scene.floor));
      continue;
    }
    // The shading and the quieter stretches belong to the chart's first value line.
    const shaded = first === null && parts.fill !== null;
    const drawing = drawCurve(line.curve, view, scene.floor, shaded);
    put(own.line, "d", drawing.line);
    paintDots(own, line, scene.sizes, view, change);
    if (shaded) paintShading(parts, drawing, plot.top + plot.height, moving);
    first ??= line;
  }
  const strength = parts.strength === null || first === null ? null : curveStrength(first.curve, view);
  if (parts.strength !== null && first !== null) {
    put(parts.strength, "x1", plot.left.toFixed(2));
    put(parts.strength, "x2", (plot.left + plot.width).toFixed(2));
    parts.strengthStops.forEach((stop, index) => {
      put(stop, "stop-opacity", (strength?.[index] ?? 1).toFixed(3));
    });
  }
}

/** The offsets of the strength's stops, which never change. */
export const STRENGTH_OFFSETS: readonly number[] = Array.from({ length: STOPS + 1 }, (_, index) => index / STOPS);

/** Where the line a dot begins is drawn from now; null while none of it is in view. */
function beginningOf(root: Element, id: string): { readonly x: number; readonly y: number } | null {
  const line = root.querySelector(`[data-curve="${CSS.escape(id)}"]`)?.getAttribute("d") ?? "";
  const [, x, y] = /^M(-?[\d.]+),(-?[\d.]+)/u.exec(line) ?? [];
  return x === undefined || y === undefined ? null : { x: Number(x), y: Number(y) };
}

/** Puts the marks that are elements of their own, the first and last dots and the checkpoints, where a view shows them. */
export function placeMarks(root: Element, view: ChartView, moving: boolean): void {
  const { x, y } = placedIn(view);
  for (const mark of root.querySelectorAll<SVGElement>("[data-mark]")) {
    // While the view moves, the first dot stays on the beginning of its line, wherever that is on this frame.
    const line = mark.dataset["first"];
    if (moving && line !== undefined) {
      const begins = beginningOf(root, line);
      mark.setAttribute("visibility", begins === null ? "hidden" : "visible");
      mark.setAttribute("cx", String(begins?.x ?? 0));
      mark.setAttribute("cy", String(begins?.y ?? 0));
      continue;
    }
    const [time = NaN, value = NaN] = (mark.dataset["mark"] ?? "").split(" ").map(Number);
    const size = sizeAt(x(time), view);
    // Rounded as the chart rounds its own positions, so a mark and the reading on it are in exactly one place.
    const place = { x: round(x(time)), y: round(y(value)) };
    if (size === 0) mark.setAttribute("visibility", "hidden");
    else mark.removeAttribute("visibility");
    if (mark instanceof SVGCircleElement) {
      mark.setAttribute("cx", String(place.x));
      mark.setAttribute("cy", String(place.y));
    } else mark.setAttribute("d", diamond(place, CHECKPOINT_REACH * size));
  }
}
