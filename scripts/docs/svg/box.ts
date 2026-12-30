// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { num, onDots, type Context } from "./context.ts";
import type { Corners } from "./shapes.ts";

interface Shapes {
  readonly cornersOf: (style: CSSStyleDeclaration, w: number, h: number) => Corners;
  readonly shrink: (corner: { x: number; y: number }, by: number) => { x: number; y: number };
  readonly mapCorners: (
    corners: Corners,
    change: (corner: { x: number; y: number }) => { x: number; y: number },
  ) => Corners;
  readonly shapeAttributes: (
    x: number,
    y: number,
    w: number,
    h: number,
    corners: Corners,
  ) => { readonly tag: "rect" | "path"; readonly attributes: string };
  readonly shadows: (
    style: CSSStyleDeclaration,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => { readonly outer: string; readonly inner: string };
}

/** What a box paints with its own style: shadows, background colour and gradients, and borders. */
export function makeBox(
  ctx: Context,
  colour: (css: string) => string | null,
  splitTop: (text: string, separator: string) => string[],
  shapes: Shapes,
  gradient: (image: string, x: number, y: number, w: number, h: number) => string | null,
) {
  const { note } = ctx;
  const { cornersOf, shrink, mapCorners, shapeAttributes, shadows } = shapes;

  const paintBox = (style: CSSStyleDeclaration, left: number, top: number, width: number, height: number): string => {
    const { x, y, w, h } = onDots(left, top, width, height);
    if (w <= 0 || h <= 0) return "";
    const corners = cornersOf(style, w, h);
    const shadow = shadows(style, x, y, w, h);
    let result = shadow.outer;
    const layers = style.backgroundImage === "none" ? [] : splitTop(style.backgroundImage, ",");
    const fill = style.visibility === "hidden" ? null : colour(style.backgroundColor);
    const shape = shapeAttributes(x, y, w, h, corners);
    if (fill !== null) result += `<${shape.tag} ${shape.attributes} fill="${fill}"/>`;
    for (const layer of [...layers].reverse()) {
      const paint = gradient(layer, x, y, w, h);
      if (paint !== null) result += `<${shape.tag} ${shape.attributes} fill="${paint}"/>`;
      else if (layer !== "none" && !/^(linear|radial)-gradient/.test(layer))
        note(
          layer.startsWith("repeating")
            ? "repeating gradient not drawn"
            : `background image not drawn: ${layer.slice(0, 60)}`,
        );
    }
    // Inset shadows sit on top of the background and under the content.
    result += shadow.inner;
    const widths = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].map(
      (value) => Number.parseFloat(value),
    );
    const styles = [style.borderTopStyle, style.borderRightStyle, style.borderBottomStyle, style.borderLeftStyle];
    const tints = [style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor];
    if (!widths.some((value) => value > 0) || style.visibility === "hidden") return result;
    const uniform =
      widths.every((value) => value === widths[0]) &&
      tints.every((tint) => tint === tints[0]) &&
      styles.every((kind) => kind === "solid");
    if (uniform) {
      const edge = colour(tints[0] ?? "");
      const bw = widths[0] ?? 0;
      if (edge === null) return result;
      const inner = shapeAttributes(
        x + bw / 2,
        y + bw / 2,
        w - bw,
        h - bw,
        mapCorners(corners, (corner) => shrink(corner, bw / 2)),
      );
      return `${result}<${inner.tag} ${inner.attributes} fill="none" stroke="${edge}" stroke-width="${num(bw)}"/>`;
    }
    const sides: [number, number, number, number, number][] = [
      [0, x, y, w, widths[0] ?? 0],
      [1, x + w - (widths[1] ?? 0), y, widths[1] ?? 0, h],
      [2, x, y + h - (widths[2] ?? 0), w, widths[2] ?? 0],
      [3, x, y, widths[3] ?? 0, h],
    ];
    for (const [index, sx, sy, sw, sh] of sides) {
      const edge = (widths[index] ?? 0) > 0 && styles[index] !== "none" ? colour(tints[index] ?? "") : null;
      if (edge === null) continue;
      if (styles[index] !== "solid") note(`${styles[index] ?? "border"} border drawn solid`);
      result += `<rect x="${num(sx)}" y="${num(sy)}" width="${num(sw)}" height="${num(sh)}" fill="${edge}"/>`;
    }
    return result;
  };

  return { paintBox };
}
