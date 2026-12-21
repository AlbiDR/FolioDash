// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { num, type Context } from "./context.ts";

export interface Corner {
  readonly x: number;
  readonly y: number;
}
export type Corners = readonly [Corner, Corner, Corner, Corner];

/** Boxes as SVG: rounded rectangles, linear gradients and shadows. */
export function makeShapes(
  ctx: Context,
  colour: (css: string) => string | null,
  splitTop: (text: string, separator: string) => string[],
) {
  const { defs, note, next } = ctx;
  // ---- shapes
  const toPixels = (value: string, basis: number): number =>
    value.endsWith("%") ? (Number.parseFloat(value) * basis) / 100 : Number.parseFloat(value) || 0;

  const cornersOf = (style: CSSStyleDeclaration, w: number, h: number): readonly [Corner, Corner, Corner, Corner] => {
    const read = (property: string): Corner => {
      const [first = "0", second = first] = property.split(" ");
      return { x: toPixels(first, w), y: toPixels(second, h) };
    };
    const raw = [
      read(style.borderTopLeftRadius),
      read(style.borderTopRightRadius),
      read(style.borderBottomRightRadius),
      read(style.borderBottomLeftRadius),
    ] as const;
    const factor = Math.min(
      1,
      w / Math.max(raw[0].x + raw[1].x, 0.0001),
      w / Math.max(raw[3].x + raw[2].x, 0.0001),
      h / Math.max(raw[0].y + raw[3].y, 0.0001),
      h / Math.max(raw[1].y + raw[2].y, 0.0001),
    );
    const scale = (corner: Corner): Corner => ({ x: corner.x * factor, y: corner.y * factor });
    return [scale(raw[0]), scale(raw[1]), scale(raw[2]), scale(raw[3])];
  };
  const shrink = (corner: Corner, by: number): Corner => ({
    x: Math.max(corner.x - by, 0),
    y: Math.max(corner.y - by, 0),
  });
  const mapCorners = (corners: Corners, change: (corner: Corner) => Corner): Corners => [
    change(corners[0]),
    change(corners[1]),
    change(corners[2]),
    change(corners[3]),
  ];
  /** The outline of a rounded rectangle as path data. */
  const pathOf = (x: number, y: number, w: number, h: number, corners: Corners): string => {
    const [a, b, c, d] = corners;
    return `M${num(x + a.x)},${num(y)}H${num(x + w - b.x)}A${num(b.x)},${num(b.y)} 0 0 1 ${num(x + w)},${num(y + b.y)}V${num(y + h - c.y)}A${num(c.x)},${num(c.y)} 0 0 1 ${num(x + w - c.x)},${num(y + h)}H${num(x + d.x)}A${num(d.x)},${num(d.y)} 0 0 1 ${num(x)},${num(y + h - d.y)}V${num(y + a.y)}A${num(a.x)},${num(a.y)} 0 0 1 ${num(x + a.x)},${num(y)}Z`;
  };
  /** A rounded rectangle as the plainest element that draws it: <rect> when the corners match, else a path. */
  const shapeAttributes = (
    x: number,
    y: number,
    w: number,
    h: number,
    corners: Corners,
  ): { readonly tag: "rect" | "path"; readonly attributes: string } => {
    const [a, b, c, d] = corners;
    const same = [b, c, d].every((corner) => corner.x === a.x && corner.y === a.y);
    if (same)
      return {
        tag: "rect",
        attributes: `x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}"${a.x > 0 || a.y > 0 ? ` rx="${num(a.x)}" ry="${num(a.y)}"` : ""}`,
      };
    return { tag: "path", attributes: `d="${pathOf(x, y, w, h, corners)}"` };
  };

  // ---- shadows: outer ones are drawn blurred and clipped to the outside of the box, as CSS does.
  const shadows = (
    style: CSSStyleDeclaration,
    x: number,
    y: number,
    w: number,
    h: number,
  ): { readonly outer: string; readonly inner: string } => {
    if (style.boxShadow === "none") return { outer: "", inner: "" };
    let result = "";
    let inside = "";
    for (const entry of splitTop(style.boxShadow, ",")) {
      const inset = /\binset\b/.test(entry);
      const functional = /(?:rgba?|color|oklab|oklch|lab|lch|hsla?)\([^)]*\)/.exec(entry);
      const tint = colour(functional?.[0] ?? entry.split(" ")[0] ?? "");
      if (tint === null) continue;
      const lengths = entry
        .replace(functional?.[0] ?? "", "")
        .trim()
        .split(/\s+/)
        .map((part) => Number.parseFloat(part));
      const [offsetX = 0, offsetY = 0, blur = 0, spread = 0] = lengths;
      const corners = cornersOf(style, w, h);
      const grown = mapCorners(corners, (corner) => ({ x: corner.x + spread, y: corner.y + spread }));
      const margin = Math.ceil(blur * 3 + Math.abs(spread) + Math.abs(offsetX) + Math.abs(offsetY));
      if (inset) {
        // An inset shadow is the box turned inside out: a frame around a hole the size of the box, moved and shrunk, drawn
        // blurred and clipped to the box itself.
        const clipId = `c${String(next())}`;
        const filterId = `f${String(next())}`;
        const hole = mapCorners(corners, (corner) => shrink(corner, spread));
        defs.push(`<clipPath id="${clipId}"><path d="${pathOf(x, y, w, h, corners)}"/></clipPath>`);
        if (blur > 0)
          defs.push(
            `<filter id="${filterId}" filterUnits="userSpaceOnUse" x="${num(x - margin)}" y="${num(y - margin)}" width="${num(w + 2 * margin)}" height="${num(h + 2 * margin)}"><feGaussianBlur stdDeviation="${num(blur / 2)}"/></filter>`,
          );
        inside += `<g clip-path="url(#${clipId})"><path fill-rule="evenodd" d="M${num(x - margin)},${num(y - margin)}H${num(x + w + margin)}V${num(y + h + margin)}H${num(x - margin)}Z ${pathOf(x + offsetX + spread, y + offsetY + spread, w - 2 * spread, h - 2 * spread, hole)}" fill="${tint}"${blur > 0 ? ` filter="url(#${filterId})"` : ""}/></g>`;
        continue;
      }
      const clipId = `c${String(next())}`;
      const filterId = `f${String(next())}`;
      defs.push(
        `<clipPath id="${clipId}"><path clip-rule="evenodd" d="M${num(x - margin)},${num(y - margin)}H${num(x + w + margin)}V${num(y + h + margin)}H${num(x - margin)}Z ${pathOf(x, y, w, h, corners)}"/></clipPath>`,
      );
      if (blur > 0)
        defs.push(
          `<filter id="${filterId}" filterUnits="userSpaceOnUse" x="${num(x - margin)}" y="${num(y - margin)}" width="${num(w + 2 * margin)}" height="${num(h + 2 * margin)}"><feGaussianBlur stdDeviation="${num(blur / 2)}"/></filter>`,
        );
      const shape = shapeAttributes(x + offsetX - spread, y + offsetY - spread, w + 2 * spread, h + 2 * spread, grown);
      result += `<g clip-path="url(#${clipId})"><${shape.tag} ${shape.attributes} fill="${tint}"${blur > 0 ? ` filter="url(#${filterId})"` : ""}/></g>`;
    }
    return { outer: result, inner: inside };
  };

  return { cornersOf, shrink, mapCorners, pathOf, shapeAttributes, shadows };
}
