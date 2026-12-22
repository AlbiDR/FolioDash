// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.

/** What every part of the converter shares: the notes about what could not be drawn, the shared <defs>, and an id counter. */
export interface Context {
  readonly note: (key: string) => void;
  readonly notes: Record<string, number>;
  readonly defs: string[];
  readonly next: () => number;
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
  };
}

export const esc = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const num = (value: number): string => String(Math.round(value * 100) / 100);

/** The page's font stack is long and its fallbacks are system fonts the file does not carry; the embedded font and a generic one say the same. */
export const family = (css: string): string => (/^"?Inter"?,/.test(css) ? "Inter, sans-serif" : css.replace(/"/g, "'"));

/** The `size-adjust` of the app's Inter face (tokens.css). */
export const INTER_SIZE_ADJUST = 0.97;

/** The size written into the file: the one Inter is really drawn at, because design tools ignore `@font-face` rules. */
export const drawnSize = (fontFamily: string, fontSize: string): string =>
  family(fontFamily).startsWith("Inter,") ? `${num(Number.parseFloat(fontSize) * INTER_SIZE_ADJUST)}px` : fontSize;
