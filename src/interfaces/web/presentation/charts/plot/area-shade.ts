import type { LineShape } from "../motion/line-shape";

/**
 * The shading under a value line (owner, 2026-12-26). One gradient over the whole fill was strong at the highest point
 * and gone at the foot, so a line that grew steeply had no color under most of it. Now the color starts at the line
 * wherever the line is, and only a quarter of it still follows the height. A gradient cannot follow a line, so the
 * strength is drawn as a picture in grays, each gray an opaque layer over the last, and the fill is let through as much as
 * the picture is light (an SVG mask, which every engine draws; a CSS mask on a shape is not drawn by WebKit). Layers of the
 * color itself do not do: a browser rounds every color it lays over another, and thirty faint ones came out teal, while
 * bands side by side showed a line between every two.
 */

/** The color right under the line: this much follows the line, this much the height of the chart. */
const FOLLOWS = 0.23;
const HEIGHT = 0.07;
/** The strongest the color gets. */
export const STRONGEST = FOLLOWS + HEIGHT;
/** One gray differs so little from the next that no edge is seen. */
const LAYERS = 32;
/** How light each layer of the picture is, from the lowest and faintest to the one along the line. */
export const LAYER_LIGHT: readonly number[] = Array.from({ length: LAYERS }, (_, index) => (index + 1) / LAYERS);
/** The color reaches at least this part of the chart's height down, so a low stretch of the line keeps its color. */
const LEAST_REACH = 0.33;
/** The color changes its depth over this many units to each side, so a step in the line leaves no streak below it. */
const SMOOTH = 60;
/** At either end the color fades in over this many units inside the line's last dot, or this part of a narrow chart. */
const SIDE = 92;
const SIDE_PART = 0.22;
/** It begins this far outside the dot, where the lines across the chart do (GUIDE_OVERHANG), so the dot stands in color. */
const PAST = 4;
/** How far apart the layers' edges are read, and how many places are read at most. */
const STEP = 10;
const MOST_PLACES = 120;
/** At how many heights the color is worked out at each of them. */
const READS = 20;

/** The color falls as the square of what is left of its way. */
function left(way: number): number {
  const rest = 1 - Math.min(1, Math.max(0, way));
  return rest * rest;
}

const POWER = 2.5;
/** How far the color has come on its way in: quick from outside the dot, then slower and slower, to rest without a corner. */
const comeIn = (part: number): number => 1 - (1 - part) ** POWER;
const SIDE_STOPS = 8;
export const SIDE_FADE: readonly (readonly [part: number, opacity: number])[] = Array.from(
  { length: SIDE_STOPS + 1 },
  (_, index) => [index / SIDE_STOPS, comeIn(index / SIDE_STOPS)],
);

export interface AreaShade {
  /** The layers of the picture, each a closed path from above the line down to where its strength is reached (LAYER_LIGHT). */
  readonly layers: readonly string[];
  /** The fills, going on past the first and the last dot. */
  readonly fills: readonly string[];
  readonly start: number;
  readonly end: number;
  /** The part of the way from start to end over which either side fades. */
  readonly side: number;
}

function heightsAt(shape: LineShape, places: readonly number[]): number[] {
  let index = 0;
  return places.map((place) => {
    while (index < shape.length - 1 && (shape[index]?.end ?? 0) < place) index += 1;
    const piece = shape[index];
    if (piece === undefined) return 0;
    const t = Math.min(1, Math.max(0, (place - piece.start) / (piece.end - piece.start)));
    const [a, b, c, d] = piece.y;
    const rest = 1 - t;
    return rest * rest * rest * a + 3 * rest * rest * t * b + 3 * rest * t * t * c + t * t * t * d;
  });
}

/** The mean over `reach` places to each side, twice, which leaves no corner. The ends count on beyond themselves. */
function smooth(values: readonly number[], reach: number): readonly number[] {
  if (reach < 1) return values;
  let result = values;
  for (let pass = 0; pass < 2; pass += 1) {
    const from = result;
    const last = from.length - 1;
    const at = (index: number): number => from[Math.min(last, Math.max(0, index))] ?? 0;
    let sum = 0;
    for (let index = -reach; index <= reach; index += 1) sum += at(index);
    result = from.map((_, index) => {
      const mean = sum / (2 * reach + 1);
      sum += at(index + reach + 1) - at(index - reach);
      return mean;
    });
  }
  return result;
}

/**
 * The shading of the fills drawn as `areas`, whose upper edge is `shape` (readShape) and whose foot lies at `foot`. `unit` is one unit of the screen in the drawing's
 * own coordinates, which a drawing on its way to another period is stretched in. Null when there is no line.
 */
export function areaShade(areas: readonly string[], shape: LineShape, foot: number, unit = 1): AreaShade | null {
  const [first, last] = [shape[0], shape[shape.length - 1]];
  if (first === undefined || last === undefined) return null;
  const [start, end] = [first.start, last.end];
  const count = Math.min(MOST_PLACES, Math.max(2, Math.ceil((end - start) / (STEP * unit)) + 1));
  const gap = (end - start) / (count - 1);
  const places = Array.from({ length: count }, (_, index) => start + index * gap);
  const line = heightsAt(shape, places);
  const top = Math.min(...line);
  const height = Math.max(foot - top, 1e-6);
  const reach = Math.round((SMOOTH * unit) / gap / 2);
  const smoothed = smooth(line, reach);
  const depths = smooth(
    line.map((y) => Math.hypot(foot - y, LEAST_REACH * height)),
    reach,
  );
  const strength = (place: number, y: number): number =>
    FOLLOWS * left((y - (smoothed[place] ?? 0)) / (depths[place] ?? 1)) + HEIGHT * left((y - top) / height);
  // How far down the color is stronger than each layer's limit. It only gets weaker on the way down, so it is read at a few
  // heights and every limit is found between two of them in one walk.
  const edges: string[][] = LAYER_LIGHT.map(() => []);
  places.forEach((x, place) => {
    const lowest = Math.max((smoothed[place] ?? 0) + (depths[place] ?? 0), foot);
    const drop = (lowest - top + 1) / READS;
    let [y, high, low] = [top - 1, STRONGEST, strength(place, top - 1)];
    for (let layer = LAYERS - 1; layer >= 0; layer -= 1) {
      const limit = STRONGEST * ((layer + 0.5) / LAYERS);
      while (low > limit && y < lowest) {
        y += drop;
        high = low;
        low = strength(place, y);
      }
      const back = low < limit && high > limit ? ((limit - low) / (high - low)) * drop : 0;
      edges[layer]?.push(`L${x.toFixed(1)},${(y - back).toFixed(1)}`);
    }
  });
  const past = PAST * unit;
  const [from, to] = [start - past, end + past];
  const at = (x: number, y: number): string => `${x.toFixed(2)},${y.toFixed(2)}`;
  // Outside the two dots every layer goes on level.
  const layers = edges.map((edge) => {
    const levels = [edge[0], edge[edge.length - 1]].map((point) => Number(point?.split(",")[1] ?? top));
    return `M${at(from, top - 1)}L${at(from, levels[0] ?? top)}${edge.join("")}L${at(to, levels[1] ?? top)}L${at(to, top - 1)}Z`;
  });
  // While the drawing moves, the first path carries every run and the others wait, empty.
  const latest = areas.findLastIndex((area) => area !== "");
  const fills = areas.map((area, index) => {
    if (area === "") return area;
    const drawn = index === 0 ? area.replace(/^M/u, `M${at(from, foot)}L${at(from, line[0] ?? foot)}L`) : area;
    if (index !== latest) return drawn;
    const corners = drawn.lastIndexOf("L", drawn.lastIndexOf("L") - 1);
    return `${drawn.slice(0, corners)}L${at(to, line[count - 1] ?? foot)}L${at(to, foot)}${drawn.slice(corners)}`;
  });
  const side = Math.min(SIDE_PART, ((SIDE + PAST) * unit) / (to - from));
  return { layers, fills, start: from, end: to, side };
}

/** Where each stop of the sideways fade stands between the two ends, and how strong the color is there. */
export function sideStops(side: number): readonly (readonly [offset: number, opacity: number])[] {
  const near = SIDE_FADE.map(([part, opacity]) => [part * side, opacity] as const);
  return [...near, ...near.map(([offset, opacity]) => [1 - offset, opacity] as const).toReversed()];
}
