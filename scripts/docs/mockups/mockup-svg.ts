// The drawing kit for the mockup pictures: palette, a text scale and SVG primitives. Coordinates are in the pixels of the
// original phone screenshot (the picture is 1080 wide), so a mockup overlays a screenshot one to one.

export const FONT = "Inter, -apple-system, 'SF Pro Text', Helvetica, Arial, sans-serif";
export const PAGE = "#0e0e10";
export const PANEL = "#16171b";
export const CARD = "#1a1b1f";
export const BORDER = "#393a3e";
export const DIVIDER = "#2a2c32";
export const FG = "#ffffff";
export const MUTED = "#b3b4b9";
export const FAINT = "#8b8e96";
export const GREEN = "#3fcf8e";
export const HIGH_GREEN = "#74dbaa";
export const LOSS = "#f0707a";
export const BLUE = "#71a1f5";
export const BAR_GREEN = "#35b87d";
export const BAR_GREEN_HIGH = "#42e29d";
export const BAR_RED = "#df6079";
export const ORANGE = "#f5b24a";
export const PURPLE = "#a78bfa";
/** Fund colours kept clear of the blue accent and the gain green. */
export const MAGENTA = "#e07bd6";
export const CYAN = "#4ec9dc";
export const FUND_COLOURS: readonly string[] = [MAGENTA, CYAN, ORANGE, PURPLE];

export const VIEW = { x: 100, y: 77, width: 1080, height: 8480 } as const;

/** Nine sizes only: sizes the sketches asked for are snapped onto this scale. */
const SIZE_SCALE: Readonly<Record<number, number>> = {
  24: 26,
  25: 26,
  29: 28,
  30: 31,
  32: 31,
  34: 33,
  36: 38,
  40: 38,
  52: 56,
  60: 56,
};

const escapeText = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n = (value: number): string => String(value);

export type Anchor = "start" | "middle" | "end";
export interface Shape {
  readonly fill?: string;
  readonly stroke?: string;
  readonly width?: number;
  readonly extra?: string;
}
/** One run of a line of text: its text, colour, weight and an optional gap before it. */
export type Run = readonly [text: string, fill: string, weight: number, gap: number];

export class Svg {
  private readonly parts: string[] = [];

  add(markup: string): void {
    this.parts.push(markup);
  }
  open(id: string, transform?: string): void {
    this.add(transform === undefined ? `<g id="${id}">` : `<g id="${id}" transform="${transform}">`);
  }
  close(): void {
    this.add("</g>");
  }
  toString(): string {
    return this.parts.join("\n");
  }

  rect(
    x: number,
    y: number,
    w: number,
    h: number,
    radius = 0,
    { fill = "none", stroke, width = 2, extra = "" }: Shape = {},
  ): void {
    const edge = stroke === undefined ? "" : ` stroke="${stroke}" stroke-width="${n(width)}"`;
    this.add(
      `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(radius)}" fill="${fill}"${edge} ${extra}/>`,
    );
  }
  line(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    {
      stroke = DIVIDER,
      width = 2,
      dash,
      cap = "butt",
    }: { stroke?: string; width?: number; dash?: string; cap?: string } = {},
  ): void {
    const dashes = dash === undefined ? "" : ` stroke-dasharray="${dash}"`;
    this.add(
      `<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" stroke="${stroke}" stroke-width="${n(width)}" stroke-linecap="${cap}"${dashes}/>`,
    );
  }
  circle(cx: number, cy: number, r: number, { fill = "none", stroke, width = 2 }: Shape = {}): void {
    const edge = stroke === undefined ? "" : ` stroke="${stroke}" stroke-width="${n(width)}"`;
    this.add(`<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}"${edge}/>`);
  }
  path(d: string, { fill = "none", stroke, width = 2, extra = "" }: Shape = {}): void {
    const edge =
      stroke === undefined
        ? ""
        : ` stroke="${stroke}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"`;
    this.add(`<path d="${d}" fill="${fill}"${edge} ${extra}/>`);
  }

  /** Text whose vertical centre is `cy`; the baseline is worked out from the size. */
  text(x: number, cy: number, content: string, size = 36, fill = FG, weight = 400, anchor: Anchor = "start"): void {
    const snapped = SIZE_SCALE[size] ?? size;
    const baseline = (cy + snapped * 0.36).toFixed(1);
    this.add(
      `<text x="${n(x)}" y="${baseline}" font-size="${n(snapped)}" font-weight="${n(weight)}" fill="${fill}" text-anchor="${anchor}">${escapeText(content)}</text>`,
    );
  }
  /** Several coloured runs on one line. */
  runs(x: number, cy: number, size: number, anchor: Anchor, parts: readonly Run[]): void {
    const snapped = SIZE_SCALE[size] ?? size;
    const baseline = (cy + snapped * 0.36).toFixed(1);
    const spans = parts
      .map(
        ([content, fill, weight, gap]) =>
          `<tspan fill="${fill}" font-weight="${n(weight)}"${gap === 0 ? "" : ` dx="${n(gap)}"`}>${escapeText(content)}</tspan>`,
      )
      .join("");
    this.add(`<text x="${n(x)}" y="${baseline}" font-size="${n(snapped)}" text-anchor="${anchor}">${spans}</text>`);
  }

  chevron(x: number, y: number, colour = FAINT, scale = 1, direction: "right" | "down" = "right"): void {
    const d = direction === "right" ? "M-9,-17 L9,0 L-9,17" : "M-17,-8 L0,9 L17,-8";
    this.add(
      `<g transform="translate(${n(x)},${n(y)}) scale(${n(scale)})"><path d="${d}" fill="none" stroke="${colour}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></g>`,
    );
  }

  /** A card surface with a hairline border. */
  card(x: number, y: number, w: number, h: number, id: string, radius = 44, fill = CARD): void {
    this.rect(x, y, w, h, radius, { fill, stroke: BORDER, width: 2.2, extra: `id="${id}-bg"` });
  }
  /** The faint top edge light on a button. */
  highlight(x: number, y: number, w: number, radius: number): void {
    this.add(
      `<line x1="${n(x + radius)}" y1="${n(y + 1.5)}" x2="${n(x + w - radius)}" y2="${n(y + 1.5)}" stroke="url(#hl)" stroke-width="1.5"/>`,
    );
  }
}
