import { type ChartView, type MorphTransform, mapTo } from "./geometry-morph";
import { type LineGlide, type Span, drawGlide, heightAt, moveShape, planGlide, readShape } from "./line-shape";
import { readStrengths, strengthOf, strengthsBetween } from "../estimate/strength-glide";

/**
 * The drawing under the camera. A period also sets how many points the line has, so the old drawing and the new one are
 * two different lines, and handing over from one to the other at any one moment shows as a twitch. The new drawing
 * itself therefore starts as the old line and glides into its own shape along the way (line-shape.ts), with its fill,
 * its net invested steps, its breaks and its marks, and has it before the camera settles: at the end nothing is left
 * to change. The heights between the two are a movement, never a reading, and carry no amount.
 */

/** The share of the camera's way by which the line has its own shape. */
const SHAPED_BY = 0.85;

/** How far the line has glided from the old shape (0) to its own (1) at `progress` of the camera's way. */
export function shapeShare(progress: number): number {
  const share = Math.min(1, Math.max(0, progress / SHAPED_BY));
  return share * share * (3 - 2 * share);
}

/** The marks a series carries: rings and dots on its line, and checkpoint diamonds. */
const MARKS = "circle, .checkpoint-marker";

/** Attributes and opacity written while the drawing moves, and the way back to what the chart drew. */
export function createHold() {
  const written = new Map<Element, Map<string, { readonly drawn: string; now: string }>>();
  const faded = new Set<SVGElement>();
  return {
    set(element: Element, name: string, value: string): void {
      const held = written.get(element) ?? new Map<string, { readonly drawn: string; now: string }>();
      written.set(element, held);
      const entry = held.get(name);
      if (entry === undefined) held.set(name, { drawn: element.getAttribute(name) ?? "", now: value });
      else entry.now = value;
      element.setAttribute(name, value);
    },
    fade(element: SVGElement, opacity: number): void {
      faded.add(element);
      element.style.opacity = opacity.toFixed(3);
    },
    release(): void {
      for (const [element, held] of written)
        // A newer drawing may already have been written over the movement: that one stays.
        for (const [name, { drawn, now }] of held)
          if (element.getAttribute(name) === now) element.setAttribute(name, drawn);
      for (const element of faded) element.style.removeProperty("opacity");
    },
  };
}

const inverse = (map: MorphTransform): MorphTransform => ({
  scaleX: 1 / map.scaleX,
  translateX: -map.translateX / map.scaleX,
  scaleY: 1 / map.scaleY,
  translateY: -map.translateY / map.scaleY,
});

const paths = (root: Element, kind: "line" | "area"): SVGPathElement[] => [
  ...root.querySelectorAll<SVGPathElement>(`path.${kind}`),
];
/** The shading under a line, whose fill is the shape it is cut to. */
const shades = (root: Element): SVGGElement[] => [...root.querySelectorAll<SVGGElement>(".area-shade")];
const drawn = (list: readonly SVGPathElement[]): string[] => list.map((path) => path.getAttribute("d") ?? "");
const numberOf = (element: Element, name: string): number => Number(element.getAttribute(name));

/** Every series of a drawing by its id. */
function seriesOf(root: Element): Map<string, SVGGElement> {
  return new Map(
    [...root.querySelectorAll<SVGGElement>("[data-series]")].map((group) => [
      group.getAttribute("data-series") ?? "",
      group,
    ]),
  );
}

/** True when two drawings have the same lines, so nothing of the shape would move. */
export function sameLines(left: Element, right: Element): boolean {
  return drawn(paths(left, "line")).join() === drawn(paths(right, "line")).join();
}

/** The drawing's movement from the old shape to its own. */
export interface DrawingGlide {
  /** Draws the shape at `progress` of the camera's way, the drawing standing at `map` and its plot at `plot`. */
  readonly follow: (progress: number, map: MorphTransform, plot: ChartView["plot"]) => void;
  /** Puts back exactly what the chart drew. */
  readonly release: () => void;
}

/**
 * Takes hold of `node`, the settled drawing in `to`, to glide from the shape of `ghost`, a copy of the old one drawn in
 * `ghostView` and seen in `from`. The copy keeps only what the new drawing has no counterpart for, which fades as it
 * leaves. Both must be in the page, since a mark fades from and to the opacity its style gives it.
 */
export function glideDrawing(options: {
  readonly node: SVGGElement;
  readonly ghost: SVGGElement;
  readonly ghostView: ChartView;
  readonly from: ChartView;
  readonly to: ChartView;
}): DrawingGlide {
  const { node, ghost, to } = options;
  const hold = createHold();
  const placed = mapTo(options.ghostView, to);
  // The two edges of a view's plot, as places in the new drawing.
  const seen = (view: ChartView): Span => {
    const map = inverse(mapTo(to, view));
    const { left, width } = view.plot;
    return [left * map.scaleX + map.translateX, (left + width) * map.scaleX + map.translateX];
  };
  const [fromView, toView] = [seen(options.from), seen(to)];
  // Read before anything is written or taken away, so the browser works the styles out once.
  const opacities = new Map(
    [node, ghost].flatMap((root) =>
      [...root.querySelectorAll(`[data-series], path.line, .area-shade, ${MARKS}`)].map(
        (element) => [element, Number(getComputedStyle(element).opacity)] as const,
      ),
    ),
  );
  const opacityOf = (element: Element): number => opacities.get(element) ?? 1;
  const guests: Element[] = [];
  const steps: ((share: number, view: Span, foot: number) => void)[] = [];
  const fade = (element: SVGElement, start: number, end: number): void => {
    steps.push((share) => {
      hold.fade(element, start + (end - start) * share);
    });
  };

  const glideLines = (group: SVGGElement, old: SVGGElement): LineGlide | null => {
    const [lines, areas, oldLines] = [paths(group, "line"), paths(group, "area"), paths(old, "line")];
    const glide = planGlide(moveShape(readShape(drawn(oldLines)), placed), readShape(drawn(lines)), fromView, toView);
    if (glide === null) {
      // One of them has no line to glide from or to: what there is comes or goes.
      for (const part of [...lines, ...shades(group)]) fade(part, 0, opacityOf(part));
      for (const part of [...oldLines, ...shades(old)]) fade(part, opacityOf(part), 0);
      return null;
    }
    for (const part of [...oldLines, ...shades(old)]) part.remove();
    steps.push((share, view, foot) => {
      const shape = drawGlide(glide, view, share, foot);
      // The first path carries the whole line, its breaks included; the others wait, empty.
      lines.forEach((path, index) => {
        hold.set(path, "d", index === 0 ? shape.line : "");
      });
      areas.forEach((path, index) => {
        hold.set(path, "d", index === 0 ? shape.area : "");
      });
    });
    return glide;
  };

  const glideStrength = (group: SVGGElement, old: SVGGElement): void => {
    const [gradient, before] = [strengthOf(group), strengthOf(old)];
    if (gradient === null || before === null) return;
    const [start, own] = [readStrengths(before, placed), readStrengths(gradient)];
    const stops = [...gradient.children];
    steps.push((share, view) => {
      const now = strengthsBetween(start, own, share, view);
      hold.set(gradient, "x1", now.from.toFixed(3));
      hold.set(gradient, "x2", now.to.toFixed(3));
      stops.forEach((stop, index) => {
        hold.set(stop, "stop-opacity", (now.values[index] ?? 1).toFixed(3));
      });
    });
  };

  const glideMarks = (group: SVGGElement, old: SVGGElement, glide: LineGlide | null): void => {
    const oldMarks = new Map(
      [...old.querySelectorAll<SVGElement>(MARKS)].map((mark) => [mark.getAttribute("data-time"), mark]),
    );
    // A dot rides the line: as far off it as it was drawn, which is nothing but where cash steps the line under it.
    const ride = (dot: SVGElement, was: number | null, own: number | null): void => {
      if (glide === null) return;
      const x = numberOf(dot, "cx");
      const start = was === null ? 0 : was - heightAt(glide, x, 0);
      const end = own === null ? 0 : own - heightAt(glide, x, 1);
      steps.push((share) => {
        hold.set(dot, "cy", (heightAt(glide, x, share) + start + (end - start) * share).toFixed(3));
      });
    };
    const inPlace = (mark: Element): number => numberOf(mark, "cy") * placed.scaleY + placed.translateY;
    const firstDot = group.querySelector("circle");
    for (const mark of group.querySelectorAll<SVGElement>(MARKS)) {
      const time = mark.getAttribute("data-time");
      const before = oldMarks.get(time);
      oldMarks.delete(time);
      const [start, end] = [before === undefined ? 0 : opacityOf(before), opacityOf(mark)];
      if (start !== end) fade(mark, start, end);
      if (mark.tagName === "circle") {
        ride(mark, before === undefined ? null : inPlace(before), numberOf(mark, "cy"));
        const [from, own] = [before === undefined ? 0 : numberOf(before, "r"), numberOf(mark, "r")];
        if (before !== undefined && from !== own)
          steps.push((share) => {
            hold.set(mark, "r", (from + (own - from) * share).toFixed(3));
          });
      }
      before?.remove();
    }
    for (const mark of oldMarks.values()) {
      fade(mark, opacityOf(mark), 0);
      if (mark.tagName !== "circle") continue;
      // A dot that leaves does so on the line, so the drawing carries it until it has gone.
      const y = inPlace(mark);
      mark.setAttribute("cx", (numberOf(mark, "cx") * placed.scaleX + placed.translateX).toFixed(3));
      mark.setAttribute("cy", y.toFixed(3));
      group.insertBefore(mark, firstDot);
      guests.push(mark);
      ride(mark, y, null);
    }
  };

  const oldSeries = seriesOf(ghost);
  for (const [id, group] of seriesOf(node)) {
    const old = oldSeries.get(id);
    oldSeries.delete(id);
    if (old === undefined) fade(group, 0, opacityOf(group));
    else {
      glideStrength(group, old);
      glideMarks(group, old, glideLines(group, old));
    }
  }
  for (const group of oldSeries.values()) fade(group, opacityOf(group), 0);

  return {
    follow: (progress, map, { left, top, width, height }) => {
      const share = shapeShare(progress);
      const out = inverse(map);
      const view: Span = [left * out.scaleX + out.translateX, (left + width) * out.scaleX + out.translateX];
      const foot = (top + height) * out.scaleY + out.translateY;
      for (const step of steps) step(share, view, foot);
    },
    release: () => {
      hold.release();
      for (const guest of guests) guest.remove();
    },
  };
}
