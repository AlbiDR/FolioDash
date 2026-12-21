// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { num, type Context } from "./context.ts";

export interface Clip {
  /** True when the clip leaves nothing to see, as the "visually hidden" text pattern does. */
  readonly empty: boolean;
  /** An attribute for the element's group, or nothing when the element is not clipped. */
  readonly attribute: string;
}

/** CSS `clip-path: inset()` on an element, which is how the app hides text from the eye and shapes a sliding pill. */
export function makeClip(ctx: Context) {
  const { defs, note, next } = ctx;
  const none: Clip = { empty: false, attribute: "" };

  const lengthOf = (value: string, basis: number): number =>
    value.endsWith("%") ? (Number.parseFloat(value) * basis) / 100 : Number.parseFloat(value) || 0;

  const clipOf = (style: CSSStyleDeclaration, x: number, y: number, w: number, h: number): Clip => {
    if (style.clipPath === "none") return none;
    const match = /^inset\((.*)\)$/.exec(style.clipPath);
    if (match?.[1] === undefined) {
      note("clip-path other than inset() not drawn");
      return none;
    }
    const [sides = "", radius] = match[1].split(/\s+round\s+/);
    const [top = "0", right = top, bottom = top, left = right] = sides.trim().split(/\s+/);
    const t = lengthOf(top, h);
    const r = lengthOf(right, w);
    const b = lengthOf(bottom, h);
    const l = lengthOf(left, w);
    const width = w - l - r;
    const height = h - t - b;
    if (width <= 0.5 || height <= 0.5) return { empty: true, attribute: "" };
    const id = `c${String(next())}`;
    const round = radius === undefined ? 0 : lengthOf(radius.trim().split(/\s+/)[0] ?? "0", Math.min(w, h));
    defs.push(
      `<clipPath id="${id}"><rect x="${num(x + l)}" y="${num(y + t)}" width="${num(width)}" height="${num(height)}"${round > 0 ? ` rx="${num(round)}"` : ""}/></clipPath>`,
    );
    return { empty: false, attribute: ` clip-path="url(#${id})"` };
  };

  return { clipOf };
}
