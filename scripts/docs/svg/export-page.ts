// The converter behind `npm run capture:svg`. `exportPage` runs inside the page: it walks the rendered DOM and writes what
// is painted (backgrounds, borders, shadows, text, images, inline SVG) as plain SVG shapes at the page's own pixel
// coordinates, so the file can be edited by hand or by an agent and still lines up with a screenshot of the same page.
// The driver bundles this file and what it imports into one script for the page (bundle.ts), because a page cannot import.
// What it cannot draw is counted in `notes` instead of dropped silently, so a gap shows up as a number to fix.

export interface PageExport {
  readonly svg: string;
  readonly notes: Readonly<Record<string, number>>;
}

import { makeColour } from "./colour.ts";
import { createContext, esc, num } from "./context.ts";
import { makeInline } from "./inline.ts";
import { makeShapes } from "./shapes.ts";
import { makeText } from "./text.ts";

export function exportPage(fontCss: string): PageExport {
  const ctx = createContext();
  const { defs, note, next, notes } = ctx;
  const width = document.documentElement.clientWidth;
  const height = Math.ceil(document.documentElement.scrollHeight);
  const { colour, splitTop } = makeColour(note);
  const { cornersOf, shrink, mapCorners, shapeAttributes, gradient, shadows } = makeShapes(ctx, colour, splitTop);
  const { ascentOf, textStyle, textOf } = makeText(colour);
  const { inlineSvg, imageOf } = makeInline(ctx, colour);

  // ---- the walk
  const SKIPPED = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "LINK", "META", "TITLE"]);
  const stackKey = (element: Element): number => {
    const style = getComputedStyle(element);
    const positioned = style.position !== "static";
    const stacking = positioned || Number.parseFloat(style.opacity) < 1 || style.transform !== "none";
    if (style.zIndex !== "auto" && (positioned || style.display === "flex" || style.display === "grid"))
      return Number.parseInt(style.zIndex, 10);
    return stacking ? 0.5 : 0;
  };

  const paintBox = (element: Element, style: CSSStyleDeclaration, rect: DOMRect): string => {
    const x = rect.left + window.scrollX;
    const y = rect.top + window.scrollY;
    const w = rect.width;
    const h = rect.height;
    if (w <= 0 || h <= 0) return "";
    const corners = cornersOf(style, w, h);
    let result = shadows(style, x, y, w, h);
    const layers = style.backgroundImage === "none" ? [] : splitTop(style.backgroundImage, ",");
    const fill = style.visibility === "hidden" ? null : colour(style.backgroundColor);
    const shape = shapeAttributes(x, y, w, h, corners);
    if (fill !== null) result += `<${shape.tag} ${shape.attributes} fill="${fill}"/>`;
    for (const layer of [...layers].reverse()) {
      const paint = gradient(layer, x, y, w, h);
      if (paint === null)
        note(layer.startsWith("repeating") ? "repeating gradient not drawn" : "background image not drawn");
      else result += `<${shape.tag} ${shape.attributes} fill="${paint}"/>`;
    }
    const widths = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].map(
      (value) => Number.parseFloat(value),
    );
    const styles = [style.borderTopStyle, style.borderRightStyle, style.borderBottomStyle, style.borderLeftStyle];
    const tints = [style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor];
    if (widths.some((value) => value > 0) && style.visibility !== "hidden") {
      const uniform =
        widths.every((value) => value === widths[0]) &&
        tints.every((tint) => tint === tints[0]) &&
        styles.every((kind) => kind === "solid");
      if (uniform) {
        const edge = colour(tints[0] ?? "");
        const bw = widths[0] ?? 0;
        if (edge !== null) {
          const inner = shapeAttributes(
            x + bw / 2,
            y + bw / 2,
            w - bw,
            h - bw,
            mapCorners(corners, (corner) => shrink(corner, bw / 2)),
          );
          result += `<${inner.tag} ${inner.attributes} fill="none" stroke="${edge}" stroke-width="${num(bw)}"/>`;
        }
      } else {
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
      }
    }
    for (const pseudo of ["::before", "::after"] as const) {
      const content = getComputedStyle(element, pseudo).content;
      if (content !== "none" && content !== "normal") note(`${pseudo} content not drawn`);
    }
    if (style.backdropFilter !== "none") note("backdrop blur not drawn");
    if (style.clipPath !== "none") note("clip-path not drawn");
    if (style.maskImage !== "none") note("mask not drawn");
    return result;
  };

  const controlText = (
    element: HTMLInputElement | HTMLTextAreaElement,
    style: CSSStyleDeclaration,
    rect: DOMRect,
  ): string => {
    const value = element.value;
    const shown = value !== "" ? value : element.placeholder;
    if (shown === "") return "";
    const fill = colour(value !== "" ? style.color : getComputedStyle(element, "::placeholder").color);
    if (fill === null) return "";
    const ascent = ascentOf(style);
    const descent = Number.parseFloat(style.fontSize) * 0.25;
    const left =
      rect.left + window.scrollX + Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft);
    const baseline = rect.top + window.scrollY + (rect.height - (ascent + descent)) / 2 + ascent;
    return `<text x="${num(left)}" y="${num(baseline)}" style="${esc(textStyle(style, fill))}">${esc(shown)}</text>`;
  };

  const walk = (element: Element): string => {
    if (SKIPPED.has(element.tagName) || !(element as HTMLElement).checkVisibility()) return "";
    const style = getComputedStyle(element);
    const opacity = Number.parseFloat(style.opacity);
    if (opacity === 0) return "";
    const rect = element.getBoundingClientRect();
    let inner = "";
    if (element instanceof SVGSVGElement) inner = style.visibility === "hidden" ? "" : inlineSvg(element, rect);
    else if (element instanceof HTMLImageElement) inner = style.visibility === "hidden" ? "" : imageOf(element, rect);
    else {
      const items: { key: number; markup: string }[] = [];
      for (const child of element.childNodes) {
        if (child instanceof Text) {
          if (child.data.trim() !== "") items.push({ key: 0, markup: textOf(child, style) });
        } else if (child instanceof Element) items.push({ key: stackKey(child), markup: walk(child) });
      }
      items.sort((a, b) => a.key - b.key);
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        if (["checkbox", "radio", "range", "file", "color"].includes((element as HTMLInputElement).type))
          note(`${(element as HTMLInputElement).type} control not drawn`);
        else items.push({ key: 0, markup: controlText(element, style, rect) });
      }
      inner = items.map((item) => item.markup).join("");
    }
    const box = paintBox(element, style, rect);
    if (box === "" && inner === "") return "";
    const clipped = style.overflowX !== "visible" || style.overflowY !== "visible";
    let clipAttribute = "";
    if (clipped && inner !== "" && rect.width > 0 && rect.height > 0) {
      const bt = Number.parseFloat(style.borderTopWidth);
      const bl = Number.parseFloat(style.borderLeftWidth);
      const bw = rect.width - bl - Number.parseFloat(style.borderRightWidth);
      const bh = rect.height - bt - Number.parseFloat(style.borderBottomWidth);
      const id = `c${String(next())}`;
      const inside = shapeAttributes(
        rect.left + window.scrollX + bl,
        rect.top + window.scrollY + bt,
        bw,
        bh,
        cornersOf(style, rect.width, rect.height),
      );
      defs.push(`<clipPath id="${id}"><${inside.tag} ${inside.attributes}/></clipPath>`);
      clipAttribute = ` clip-path="url(#${id})"`;
    }
    const label =
      typeof element.className === "string" && element.className.trim() !== ""
        ? element.className.trim()
        : element.tagName.toLowerCase();
    const attributes = `data-el="${esc(label.split(/\s+/)[0] ?? label)}"${opacity < 1 ? ` opacity="${num(opacity)}"` : ""}`;
    const body = clipAttribute === "" ? `${box}${inner}` : `${box}<g${clipAttribute}>${inner}</g>`;
    return `<g ${attributes}>${body}</g>`;
  };

  const page = getComputedStyle(document.body).backgroundColor;
  const backdrop =
    colour(page) ?? colour(getComputedStyle(document.documentElement).backgroundColor) ?? "rgb(255,255,255)";
  const body = walk(document.body);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" style="-webkit-font-smoothing:antialiased" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">
<style>${fontCss}</style>
<defs>${defs.join("")}</defs>
<rect data-el="page" width="${String(width)}" height="${String(height)}" fill="${backdrop}"/>
${body}
</svg>
`;
  return { svg, notes };
}
