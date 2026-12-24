// Page side of the contrast probe: which colors every surface behind an element can have, read from computed styles.
// Bundled into one script for the page by scripts/lib/page-script.ts, so it may use nothing but the page.
import { mixedColor, readGradient, splitTop } from "../../lib/css-gradient.ts";
import { CLEAR, type Color, type Layer } from "./painted-colors.ts";

interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/** A gradient is read at its stops and at this many places between two of them: a mix can be darker than both ends. */
const BETWEEN = 3;

const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
const known = new Map<string, Color>();
/** Any CSS color as numbers, or an error: a color that cannot be read must never count as readable. */
export function colorOf(css: string, current = "rgb(0, 0, 0)"): Color {
  const text = css.replace(/\bcurrentcolor\b/gi, current);
  const before = known.get(text);
  if (before !== undefined) return before;
  if (probe === null) throw new Error("the page has no canvas to read colors with");
  probe.canvas.width = 1;
  probe.canvas.height = 1;
  // A canvas ignores a color it does not know and keeps the one before, so two different ones must agree.
  const taken = ["#010203", "#040506"].map((other) => {
    probe.fillStyle = other;
    probe.fillStyle = text;
    return probe.fillStyle;
  });
  if (taken[0] !== taken[1]) throw new Error(`the color ${text} cannot be read`);
  probe.fillRect(0, 0, 1, 1);
  const [red = 0, green = 0, blue = 0, alpha = 0] = probe.getImageData(0, 0, 1, 1).data;
  const color: Color = [red, green, blue, alpha / 255];
  known.set(text, color);
  return color;
}

function gradientColors(layer: string, current: string): readonly Color[] {
  const read = readGradient(layer);
  if (read === null) throw new Error(`a picture lies behind it: ${layer.slice(0, 60)}`);
  return read.stops.flatMap((stop, index) => {
    const following = read.stops[index + 1];
    const own = colorOf(stop.color, current);
    if (following === undefined || following.color === stop.color) return [own];
    const between = Array.from({ length: BETWEEN }, (_, step) =>
      colorOf(mixedColor(read.space, stop.color, following.color, (step + 1) / (BETWEEN + 1)), current),
    );
    return [own, ...between];
  });
}

type Reach = "all" | "part" | "none";
/** Boxes are read in fractions of a pixel, so a surface that ends less than one short still covers the word. */
const SLACK = 1;
const reaches = (area: Box, word: Box): Reach => {
  if (area.left >= word.right || area.right <= word.left || area.top >= word.bottom || area.bottom <= word.top)
    return "none";
  return area.left <= word.left + SLACK &&
    area.right >= word.right - SLACK &&
    area.top <= word.top + SLACK &&
    area.bottom >= word.bottom - SLACK
    ? "all"
    : "part";
};

const pixels = (value: string | undefined, whole: number): number | null => {
  if (value === undefined || !/^-?[\d.]+(?:px|%)$/.test(value)) return null;
  return value.endsWith("%") ? (Number.parseFloat(value) * whole) / 100 : Number.parseFloat(value);
};
/** How far a background picture that is drawn once, at its own size, reaches behind the word. */
function pictureReach(size: string, position: string, repeat: string, box: Box, word: Box): Reach {
  const [w = "auto", h = "auto"] = size.split(" ");
  if (["auto", "100%"].includes(w) && ["auto", "100%"].includes(h)) return "all";
  if (size === "cover") return "all";
  const width = w === "auto" ? box.right - box.left : pixels(w, box.right - box.left);
  const height = h === "auto" ? box.bottom - box.top : pixels(h, box.bottom - box.top);
  const [x, y] = position.split(" ");
  const left = width === null ? null : pixels(x, box.right - box.left - width);
  const top = height === null ? null : pixels(y, box.bottom - box.top - height);
  // A repeated or oddly placed picture may or may not lie behind the word, so both are measured.
  if (repeat !== "no-repeat" || width === null || height === null || left === null || top === null) return "part";
  return reaches(
    { left: box.left + left, top: box.top + top, right: box.left + left + width, bottom: box.top + top + height },
    word,
  );
}

/** The elements around and including `element` that fade everything in them, outermost first. */
export function fadedGroups(element: Element): Layer["groups"] {
  const groups: { of: Element; opacity: number }[] = [];
  for (let at: Element | null = element; at !== null; at = at.parentElement) {
    const opacity = Number.parseFloat(getComputedStyle(at).opacity);
    if (opacity < 1) groups.unshift({ of: at, opacity });
  }
  return groups;
}

/** The background color and pictures of one box, from the back to the front. */
function backgrounds(style: CSSStyleDeclaration, box: Box, word: Box, groups: Layer["groups"], sure: boolean): Layer[] {
  const reachOfBox = reaches(box, word);
  if (reachOfBox === "none") return [];
  const layers: Layer[] = [];
  const add = (colors: readonly Color[], reach: Reach): void => {
    if (reach === "none" || colors.every((color) => color[3] === 0)) return;
    layers.push({ colors: sure && reach === "all" && reachOfBox === "all" ? colors : [...colors, CLEAR], groups });
  };
  add([colorOf(style.backgroundColor, style.color)], "all");
  const pictures = style.backgroundImage === "none" ? [] : splitTop(style.backgroundImage, ",");
  const sizes = splitTop(style.backgroundSize, ",");
  const positions = splitTop(style.backgroundPosition, ",");
  const repeats = splitTop(style.backgroundRepeat, ",");
  for (let index = pictures.length - 1; index >= 0; index--) {
    const picture = pictures[index] ?? "none";
    if (picture === "none") continue;
    const nth = (list: readonly string[]): string => list[index % Math.max(list.length, 1)] ?? "";
    const reach = pictureReach(nth(sizes), nth(positions), nth(repeats), box, word);
    if (reach !== "none") add(gradientColors(picture, style.color), reach);
  }
  return layers;
}

/** The box of an absolutely placed ::before or ::after, or null when it takes its place in the text and lies behind nothing. */
function pseudoBox(style: CSSStyleDeclaration, box: DOMRect): Box | null {
  if (style.content === "none" || style.content === "normal" || style.display === "none") return null;
  if (style.position === "fixed") return { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  if (style.position !== "absolute") return null;
  const [left, top, width, height] = [style.left, style.top, style.width, style.height].map((value) =>
    pixels(value, 0),
  );
  if (left == null || top == null || width == null || height == null) return box;
  return { left: box.left + left, top: box.top + top, right: box.left + left + width, bottom: box.top + top + height };
}

const everywhere: Box = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
/** Everything `element` paints behind the word in `word`. */
function surfacesOf(element: Element, word: Box): Layer[] {
  const style = getComputedStyle(element);
  if (style.backgroundClip.includes("text")) return [];
  const groups = fadedGroups(element);
  const box = element.getBoundingClientRect();
  // The page's own background covers the window, however short the page is.
  const own = element === document.body || element === document.documentElement ? everywhere : box;
  const layers = backgrounds(style, own, word, groups, true);
  for (const name of ["::before", "::after"]) {
    const pseudo = getComputedStyle(element, name);
    const area = pseudoBox(pseudo, box);
    if (area === null) continue;
    const opacity = Number.parseFloat(pseudo.opacity);
    if (opacity === 0) continue;
    // It may lie behind the word or over it, and a transform may have moved it, so the word is measured with and without.
    const faded = opacity < 1 ? [...groups, { of: `${name} ${String(layers.length)}`, opacity }] : groups;
    layers.push(...backgrounds(pseudo, area, word, faded, false));
  }
  return layers;
}

/** The element and everything it is in, from the front to the back. */
export function ancestors(element: Element): Element[] {
  const found: Element[] = [];
  for (let at: Element | null = element; at !== null; at = at.parentElement) found.push(at);
  return found;
}

/** What the elements in `stack`, listed from the front to the back, paint behind the word. */
export const layersOf = (stack: readonly Element[], word: Box): Layer[] =>
  [...stack].reverse().flatMap((element) => surfacesOf(element, word));
