// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { drawnSize, esc, family, num, type Context } from "./context.ts";

/** Text: one <text> per rendered line, at the position Chrome gave its first character. */
export function makeText(ctx: Context, colour: (css: string) => string | null) {
  // ---- text
  const fontContext = document.createElement("canvas").getContext("2d");
  const ascents = new Map<string, number>();
  const ascentOf = (style: CSSStyleDeclaration): number => {
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const known = ascents.get(font);
    if (known !== undefined) return known;
    let ascent = Number.parseFloat(style.fontSize) * 0.9;
    if (fontContext !== null) {
      fontContext.font = font;
      ascent = fontContext.measureText("Hg").fontBoundingBoxAscent;
    }
    ascents.set(font, ascent);
    return ascent;
  };
  const textStyle = (style: CSSStyleDeclaration, fill: string): string => {
    const parts = [
      `font-family:${family(style.fontFamily)}`,
      `font-size:${drawnSize(style.fontFamily, style.fontSize)}`,
      `font-weight:${style.fontWeight}`,
      `fill:${fill}`,
    ];
    if (style.fontStyle !== "normal") parts.push(`font-style:${style.fontStyle}`);
    if (style.letterSpacing !== "normal") parts.push(`letter-spacing:${style.letterSpacing}`);
    if (style.wordSpacing !== "0px") parts.push(`word-spacing:${style.wordSpacing}`);
    if (style.fontVariantNumeric !== "normal") parts.push(`font-variant-numeric:${style.fontVariantNumeric}`);
    if (style.fontFeatureSettings !== "normal") parts.push(`font-feature-settings:${style.fontFeatureSettings}`);
    if (style.textDecorationLine !== "none") parts.push(`text-decoration:${style.textDecorationLine}`);
    return parts.join(";");
  };
  const transformed = (style: CSSStyleDeclaration, text: string): string => {
    if (style.textTransform === "uppercase") return text.toUpperCase();
    if (style.textTransform === "lowercase") return text.toLowerCase();
    if (style.textTransform === "capitalize") return text.replace(/\b\p{L}/gu, (letter) => letter.toUpperCase());
    return text;
  };
  /** One <text> per rendered line, each placed where Chrome put its first character. */
  const textOf = (node: Text, style: CSSStyleDeclaration): string => {
    const fill = colour(style.color);
    if (fill === null || style.visibility === "hidden") return "";
    const range = document.createRange();
    const lines: { text: string; left: number; top: number }[] = [];
    const data = node.data;
    for (let index = 0; index < data.length; index++) {
      range.setStart(node, index);
      range.setEnd(node, index + 1);
      const rect = range.getClientRects()[0];
      if (rect === undefined || (rect.width < 0.01 && data[index] !== "\u200b")) continue;
      const char = transformed(style, data[index] ?? "");
      const line = lines[lines.length - 1];
      if (line !== undefined && Math.abs(rect.top - line.top) < 2) line.text += char;
      else lines.push({ text: char, left: rect.left, top: rect.top });
    }
    const ascent = ascentOf(style);
    const css = textStyle(style, fill);
    return lines
      .map(
        (line) =>
          `<text xml:space="preserve" x="${num(line.left + window.scrollX + ctx.shift.x)}" y="${num(line.top + window.scrollY + ascent + ctx.shift.y)}" style="${esc(css)}">${esc(line.text)}</text>`,
      )
      .join("");
  };

  return { ascentOf, textStyle, textOf };
}
