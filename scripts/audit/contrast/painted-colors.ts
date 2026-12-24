// The arithmetic of the contrast probe (measure-words.ts): what color a word and the surface behind it end up as when
// surfaces are painted over each other. A gradient has no single color, so each layer brings every color it can have, all
// combinations are followed, and the worst one decides. Pure, so the tests run it in Node.

/** Red, green and blue from 0 to 255, and alpha from 0 to 1. */
export type Color = readonly [red: number, green: number, blue: number, alpha: number];

export interface Layer<Group = unknown> {
  /** Every color this layer can have behind the word. A layer that may not reach the word also lists `CLEAR`. */
  readonly colors: readonly Color[];
  /** The faded elements the layer is painted in, outermost first, with their opacity. */
  readonly groups: readonly { readonly of: Group; readonly opacity: number }[];
}

/** WCAG 2.2, 1.4.11: a mark that is needed to use a control stands out 3 to 1 from what is around it. */
export const MIN_RING_CONTRAST = 3;
export const CLEAR: Color = [0, 0, 0, 0];
const WHITE: Color = [255, 255, 255, 1];

/** `top` painted over `below`. */
export function over(top: Color, below: Color): Color {
  const alpha = top[3] + below[3] * (1 - top[3]);
  if (alpha === 0) return CLEAR;
  const channel = (index: 0 | 1 | 2): number => (top[index] * top[3] + below[index] * below[3] * (1 - top[3])) / alpha;
  return [channel(0), channel(1), channel(2), alpha];
}

/** A color as a report names it. */
export const hex = (color: Color): string =>
  `#${color
    .slice(0, 3)
    .map((value) => Math.round(value).toString(16).padStart(2, "0"))
    .join("")}`;

const linear = (value: number): number => {
  const share = value / 255;
  return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
};
const luminance = ([red, green, blue]: Color): number =>
  0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);

/** The WCAG contrast of two solid colors, from 1 to 21. */
export function contrast(one: Color, other: Color): number {
  const [low = 0, high = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
}

interface OpenGroup {
  readonly of: unknown;
  readonly opacity: number;
  readonly color: Color;
}
/** The canvas and, over it, the faded groups that are still being painted. */
type Canvas = readonly OpenGroup[];

/** Finishes the innermost group: it fades as one picture, then lies over what was painted before it. */
function closeLast(canvas: Canvas): Canvas {
  const group = canvas[canvas.length - 1];
  const below = canvas[canvas.length - 2];
  if (group === undefined || below === undefined) return canvas;
  const faded: Color = [group.color[0], group.color[1], group.color[2], group.color[3] * group.opacity];
  return [...canvas.slice(0, -2), { ...below, color: over(faded, below.color) }];
}

function paint(canvas: Canvas, color: Color, groups: Layer["groups"]): Canvas {
  let open = canvas;
  const shared = (): number => {
    const differs = groups.findIndex((group, index) => open[index + 1]?.of !== group.of);
    return differs < 0 ? groups.length : differs;
  };
  while (open.length - 1 > shared()) open = closeLast(open);
  open = [...open, ...groups.slice(open.length - 1).map((group) => ({ ...group, color: CLEAR }))];
  const last = open[open.length - 1];
  return last === undefined ? open : [...open.slice(0, -1), { ...last, color: over(color, last.color) }];
}

function finish(canvas: Canvas): Color {
  let open = canvas;
  while (open.length > 1) open = closeLast(open);
  return open[0]?.color ?? WHITE;
}

const round = (color: Color): Color => [
  Math.round(color[0]),
  Math.round(color[1]),
  Math.round(color[2]),
  Math.round(color[3] * 1000) / 1000,
];
/** One canvas per distinct picture: combinations that came out the same color are followed once. */
function distinct(canvases: readonly Canvas[]): Canvas[] {
  const seen = new Map<string, Canvas>();
  for (const canvas of canvases) seen.set(canvas.map((group) => round(group.color).join()).join("|"), canvas);
  return [...seen.values()];
}

export interface Measured {
  readonly ratio: number;
  readonly word: Color;
  readonly behind: Color;
}

/**
 * The lowest contrast `word` can have over `layers`, which are listed from the back to the front. A tint in `above` lies
 * over the word and what is behind it alike.
 */
export function lowestContrast(word: Layer, layers: readonly Layer[], above: readonly Layer[] = []): Measured {
  let canvases: Canvas[] = [[{ of: null, opacity: 1, color: WHITE }]];
  for (const layer of layers)
    canvases = distinct(canvases.flatMap((canvas) => layer.colors.map((color) => paint(canvas, color, layer.groups))));
  let pairs = canvases.flatMap((canvas) =>
    word.colors.map((color) => ({ word: paint(canvas, color, word.groups), behind: canvas })),
  );
  for (const layer of above)
    pairs = pairs.flatMap((pair) =>
      layer.colors.map((color) => ({
        word: paint(pair.word, color, layer.groups),
        behind: paint(pair.behind, color, layer.groups),
      })),
    );
  let lowest: Measured | null = null;
  for (const pair of pairs) {
    const [drawn, behind] = [round(finish(pair.word)), round(finish(pair.behind))];
    const ratio = contrast(drawn, behind);
    if (lowest === null || ratio < lowest.ratio) lowest = { ratio, word: drawn, behind };
  }
  if (lowest === null) throw new Error("A word needs a color, and every layer at least one.");
  return lowest;
}
