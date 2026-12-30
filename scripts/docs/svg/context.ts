// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.

/** What every part of the converter shares: the notes about what could not be drawn, the shared <defs>, and an id counter. */
export interface Context {
  readonly note: (key: string) => void;
  readonly notes: Record<string, number>;
  readonly defs: string[];
  readonly next: () => number;
  /** How far the words of the part being drawn are moved, because the browser paints that part from a whole screen dot. */
  shift: { readonly x: number; readonly y: number };
}

export function createContext(): Context {
  const notes: Record<string, number> = {};
  let counter = 0;
  return {
    notes,
    defs: [],
    note: (key) => {
      notes[key] = (notes[key] ?? 0) + 1;
    },
    next: () => ++counter,
    shift: { x: 0, y: 0 },
  };
}

export const esc = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const num = (value: number): string => String(Math.round(value * 100) / 100);

/** A box moved to whole screen dots, edge by edge, as the browser does before it paints one. */
export function onDots(x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const dot = (value: number): number => Math.round(value * devicePixelRatio) / devicePixelRatio;
  return { x: dot(x), y: dot(y), w: dot(x + w) - dot(x), h: dot(y + h) - dot(y) };
}

/** A CSS length, a percentage of `basis`, or a `calc()` that adds and takes away such lengths, in pixels. */
export function lengthOf(value: string, basis: number): number {
  const sum = /^calc\((.*)\)$/.exec(value.trim())?.[1] ?? value;
  let total = 0;
  for (const [, sign, amount, unit] of sum.matchAll(/([+-]?)\s*([\d.]+)(%|px)?/g))
    total += (sign === "-" ? -1 : 1) * (unit === "%" ? (Number(amount) * basis) / 100 : Number(amount));
  return total;
}

/** What moves, turns and resizes a box: `translate`, `rotate` and `scale` and then `transform`, as one matrix, or null. */
export function matrixOf(style: CSSStyleDeclaration, w: number, h: number): DOMMatrix | null {
  if ([style.translate, style.rotate, style.scale, style.transform].every((value) => value === "none")) return null;
  const matrix = new DOMMatrix();
  if (style.translate !== "none") {
    const [x = "0px", y = "0px"] = style.translate.split(/\s+(?![^(]*\))/);
    matrix.translateSelf(lengthOf(x, w), lengthOf(y, h));
  }
  if (style.rotate !== "none") matrix.rotateSelf(Number.parseFloat(style.rotate));
  if (style.scale !== "none") {
    const [x = 1, y = x] = style.scale.split(" ").map(Number);
    matrix.scaleSelf(x, y);
  }
  if (style.transform !== "none") matrix.multiplySelf(new DOMMatrix(style.transform));
  return matrix.isIdentity ? null : matrix;
}

/** The page's font stack is long and its fallbacks are system fonts the file does not carry; the embedded font and a generic one say the same. */
export const family = (css: string): string => (/^"?Inter"?,/.test(css) ? "Inter, sans-serif" : css.replace(/"/g, "'"));

/** The `size-adjust` of the app's Inter face (tokens.css). */
export const INTER_SIZE_ADJUST = 0.97;

/** The size written into the file: the one Inter is really drawn at, because design tools ignore `@font-face` rules. */
export const drawnSize = (fontFamily: string, fontSize: string): string =>
  family(fontFamily).startsWith("Inter,") ? `${num(Number.parseFloat(fontSize) * INTER_SIZE_ADJUST)}px` : fontSize;
