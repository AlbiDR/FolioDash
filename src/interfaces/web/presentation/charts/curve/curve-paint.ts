import { areaShade, sideStops, STRONGEST } from "../plot/area-shade";
import { CHECKPOINT_REACH, diamond } from "../plot/chart-marks";
import { round } from "../line-chart-geometry";
import type { ChartView } from "../motion/geometry-morph";
import { curveStrength, drawCurve, drawInvested, placedIn, STRENGTH_STOPS } from "./curve-drawing";
import type { DailyCurve } from "./daily-curve";

export type RingKind = "statement" | "close" | "estimate";
export const RING_KINDS: readonly RingKind[] = ["statement", "close", "estimate"];

/** A point of the chosen step, drawn as a hollow ring on the line. */
export interface Ring {
  readonly time: number;
  readonly value: number;
  readonly kind: RingKind;
}

/** Everything a chart draws from its curve. A period and a step change the rings and the view, never the line. */
export interface CurveScene {
  readonly curve: DailyCurve;
  readonly rings: readonly Ring[];
  readonly radius: Readonly<Record<RingKind, number>>;
}

/** Rings that are in both drawings of a change, only in the new one, or only in the old one. */
export type RingGroup = "stay" | "come" | "leave";
export const RING_GROUPS: readonly RingGroup[] = ["leave", "stay", "come"];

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

/** The elements of a drawing, looked up once for each layer that is rendered. */
export interface CurveParts {
  readonly line: Element | null;
  readonly invested: Element | null;
  readonly strength: Element | null;
  readonly strengthStops: readonly Element[];
  readonly layers: readonly Element[];
  readonly cut: Element | null;
  readonly fill: Element | null;
  readonly fade: Element | null;
  readonly fadeStops: readonly Element[];
  readonly rings: ReadonlyMap<string, Element>;
  readonly ringGroups: ReadonlyMap<string, Element>;
}

export function curveParts(root: Element): CurveParts {
  const all = (query: string): readonly Element[] => [...root.querySelectorAll(query)];
  const named = (attribute: string): ReadonlyMap<string, Element> =>
    new Map(all(`[${attribute}]`).map((node) => [node.getAttribute(attribute) as string, node]));
  return {
    line: root.querySelector("[data-curve=value]"),
    invested: root.querySelector("[data-curve=invested]"),
    strength: root.querySelector(".chart-line-strength"),
    strengthStops: all(".chart-line-strength > stop"),
    layers: all(".area-layer"),
    cut: root.querySelector(".area-cut"),
    fill: root.querySelector(".area-fill"),
    fade: root.querySelector(".chart-area-fade"),
    fadeStops: all(".chart-area-fade > stop"),
    rings: named("data-ring"),
    ringGroups: named("data-rings"),
  };
}

const circle = (x: number, y: number, r: number): string => {
  const across = (r * 2).toFixed(2);
  const reach = `${r.toFixed(2)},${r.toFixed(2)}`;
  return `M${(x - r).toFixed(2)},${y.toFixed(2)}a${reach} 0 1,0 ${across},0a${reach} 0 1,0 -${across},0`;
};

/** A change of period under way: what was drawn before it, and how far it is, from 0 to 1. */
export interface Change {
  readonly before: CurveScene;
  readonly share: number;
}

function paintRings(parts: CurveParts, scene: CurveScene, view: ChartView, change: Change | null): void {
  const { x, y } = placedIn(view);
  const own = new Set(scene.rings.map(({ time }) => time));
  const old = change === null ? own : new Set(change.before.rings.map(({ time }) => time));
  const groups: Readonly<Record<RingGroup, readonly Ring[]>> = {
    stay: scene.rings.filter(({ time }) => old.has(time)),
    come: scene.rings.filter(({ time }) => !old.has(time)),
    leave: change?.before.rings.filter(({ time }) => !own.has(time)) ?? [],
  };
  const share = change?.share ?? 1;
  for (const group of RING_GROUPS) {
    const paths: Record<RingKind, string> = { statement: "", close: "", estimate: "" };
    for (const { time, value, kind } of groups[group])
      if (time >= view.time[0] && time <= view.time[1]) paths[kind] += circle(x(time), y(value), scene.radius[kind]);
    for (const kind of RING_KINDS) put(parts.rings.get(`${group}-${kind}`), "d", paths[kind]);
    put(
      parts.ringGroups.get(group),
      "opacity",
      (group === "stay" ? 1 : group === "come" ? share : 1 - share).toFixed(3),
    );
  }
}

function paintShading(parts: CurveParts, drawing: ReturnType<typeof drawCurve>, foot: number): void {
  if (parts.fill === null) return;
  const shade = areaShade(drawing.areas, drawing.shape, foot);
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

/** Draws a scene in a view: the same way at rest and on every frame of a change. */
export function paintCurve(parts: CurveParts, scene: CurveScene, view: ChartView, change: Change | null): void {
  const { plot } = view;
  const drawing = drawCurve(scene.curve, view);
  put(parts.line, "d", drawing.line);
  if (parts.invested !== null) put(parts.invested, "d", drawInvested(scene.curve, view));
  paintShading(parts, drawing, plot.top + plot.height);
  const strength = parts.strength === null ? null : curveStrength(scene.curve, view);
  if (strength !== null) {
    put(parts.strength, "x1", plot.left.toFixed(2));
    put(parts.strength, "x2", (plot.left + plot.width).toFixed(2));
    parts.strengthStops.forEach((stop, index) => {
      put(stop, "stop-opacity", (strength[index] ?? 1).toFixed(3));
    });
  }
  paintRings(parts, scene, view, change);
}

/** The offsets of the strength's stops, which never change. */
export const STRENGTH_OFFSETS: readonly number[] = Array.from(
  { length: STRENGTH_STOPS + 1 },
  (_, index) => index / STRENGTH_STOPS,
);

/** Puts the marks that are elements of their own, the last dot and the checkpoints, where a view shows them. */
export function placeMarks(root: Element, view: ChartView): void {
  const { x, y } = placedIn(view);
  for (const mark of root.querySelectorAll<SVGElement>("[data-mark]")) {
    const [time = NaN, value = NaN] = (mark.dataset["mark"] ?? "").split(" ").map(Number);
    const outside = time < view.time[0] || time > view.time[1];
    // Rounded as the chart rounds its own positions, so a mark and the reading on it are in exactly one place.
    const place = { x: round(x(time)), y: round(y(value)) };
    if (outside) mark.setAttribute("visibility", "hidden");
    else mark.removeAttribute("visibility");
    if (mark instanceof SVGCircleElement) {
      mark.setAttribute("cx", String(place.x));
      mark.setAttribute("cy", String(place.y));
    } else mark.setAttribute("d", diamond(place, CHECKPOINT_REACH));
  }
}
