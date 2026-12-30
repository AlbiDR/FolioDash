// The converter behind `npm run capture:svg`. `exportPage` runs inside the page: it walks the rendered DOM and writes what
// is painted (backgrounds, borders, shadows, text, images, inline SVG) as plain SVG shapes at the page's own pixel
// coordinates, so the file can be edited by hand or by an agent and still lines up with a screenshot of the same page.
// The driver bundles this file and what it imports into one script for the page (bundle.ts), because a page cannot import.
// What it cannot draw is counted in `notes` instead of dropped silently, so a gap shows up as a number to fix.

export interface PageExport {
  readonly svg: string;
  readonly notes: Readonly<Record<string, number>>;
}

import { makeBox } from "./box.ts";
import { makeClip } from "./clip.ts";
import { makeColour } from "./colour.ts";
import { createContext, esc, num, onDots } from "./context.ts";
import { makeGradients } from "./gradients.ts";
import { makeInline } from "./inline.ts";
import { makeLayerNames } from "./layer-names.ts";
import { makePseudo } from "./pseudo.ts";
import { makeShapes } from "./shapes.ts";
import { makeText } from "./text.ts";

/** A window onto the page, in page coordinates: what a person sees with a panel open, instead of the whole page. */
export interface PageView {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** Draws only the modal panel and its backdrop, on nothing: the page behind it is left to the file that holds it. */
  readonly overlayOnly?: boolean;
}

export function exportPage(fontCss: string, view?: PageView): PageExport {
  const ctx = createContext();
  const { defs, note, next, notes } = ctx;
  const width = view?.width ?? document.documentElement.clientWidth;
  // The window is set as tall as the page, up to a limit (settleScreen). A longer page is cut where its screenshot is.
  const whole = Math.ceil(document.documentElement.scrollHeight);
  const height = view?.height ?? Math.min(whole, window.innerHeight);
  if (view === undefined && whole > height) note(`page cut at ${String(height)}px of ${String(whole)}px`);
  const { colour, splitTop } = makeColour(note);
  const shapes = makeShapes(ctx, colour, splitTop);
  const { cornersOf, shapeAttributes } = shapes;
  const { gradient } = makeGradients(ctx, colour, splitTop);
  const { paintBox } = makeBox(ctx, colour, splitTop, shapes, gradient);
  const { ascentOf, textStyle, textOf } = makeText(ctx, colour);
  const { pseudoOf } = makePseudo(ctx, colour, paintBox, { ascentOf, textStyle });
  const { clipOf } = makeClip(ctx);
  const { inlineSvg, imageOf } = makeInline(ctx, colour);
  const { layerId } = makeLayerNames();

  // ---- the walk
  const SKIPPED = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "LINK", "META", "TITLE"]);
  /** Where a box, or what CSS adds before or after it, stands in the painting order of its parent. */
  const stackKey = (element: Element, which?: "::before" | "::after"): number => {
    const style = getComputedStyle(element, which);
    const positioned = style.position !== "static";
    const stacking = positioned || Number.parseFloat(style.opacity) < 1 || style.transform !== "none";
    if (style.zIndex !== "auto" && (positioned || style.display === "flex" || style.display === "grid"))
      return Number.parseInt(style.zIndex, 10);
    return stacking ? 0.5 : 0;
  };

  const controlText = (
    element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    style: CSSStyleDeclaration,
    rect: DOMRect,
  ): string => {
    const select = element instanceof HTMLSelectElement;
    const date = !select && element.type === "date" && element.value !== "";
    const value = select
      ? (element.selectedOptions[0]?.text ?? "")
      : date
        ? element.value.split("-").reverse().join("/")
        : element.value;
    const shown = value !== "" || select ? value : element.placeholder;
    if (shown === "") return "";
    const fill = colour(value !== "" ? style.color : getComputedStyle(element, "::placeholder").color);
    if (fill === null) return "";
    const ascent = ascentOf(style);
    const descent = Number.parseFloat(style.fontSize) * 0.25;
    const left =
      rect.left + window.scrollX + Number.parseFloat(style.borderLeftWidth) + Number.parseFloat(style.paddingLeft);
    const baseline = rect.top + window.scrollY + (rect.height - (ascent + descent)) / 2 + ascent;
    if (date) note("calendar icon of a date field not drawn");
    // Chrome keeps one pixel free on both sides of the day, the month and the year.
    const gaps = date ? ' dx="1 0 1 1 0 1 1"' : "";
    return `<text x="${num(left)}" y="${num(baseline)}"${gaps} style="${esc(textStyle(style, fill))}">${esc(shown)}</text>`;
  };

  // A modal panel sits in the top layer, above everything whatever its place in the tree, so it is drawn last.
  let drawingTopLayer = false;
  // A cell held in place while its table scrolls lies over every row, also the ones after its own, so the table draws it.
  let heldCells: { key: number; markup: string }[] = [];
  const walk = (element: Element): string => {
    if (SKIPPED.has(element.tagName)) return "";
    if (!drawingTopLayer && element.matches("dialog:modal")) return "";
    const style = getComputedStyle(element);
    // It has no box of its own, so the browser calls it not visible, but what is in it shows.
    if (style.display === "contents")
      return [...element.childNodes]
        .map((child) => (child instanceof Text ? textOf(child, style) : child instanceof Element ? walk(child) : ""))
        .join("");
    if (!element.checkVisibility()) return "";
    const opacity = Number.parseFloat(style.opacity);
    if (opacity === 0) return "";
    const rect = element.getBoundingClientRect();
    const x = rect.left + window.scrollX;
    const y = rect.top + window.scrollY;
    // With a window onto the page, what lies wholly outside it is left out.
    if (
      view !== undefined &&
      (x + rect.width < view.x || x > view.x + view.width || y + rect.height < view.y || y > view.y + view.height)
    )
      return "";
    const clip = clipOf(style, x, y, rect.width, rect.height);
    const clipX = style.overflowX !== "visible";
    const clipY = style.overflowY !== "visible";
    if (clip.empty || (clipX && rect.width === 0) || (clipY && rect.height === 0)) return "";
    // A part the browser may leave undrawn while it is out of sight is painted from a whole screen dot, words and all.
    const shiftAround = ctx.shift;
    if (style.contentVisibility === "auto") {
      const start = onDots(x, y, 0, 0);
      ctx.shift = { x: start.x - x, y: start.y - y };
    }
    let inner: string;
    if (element instanceof SVGSVGElement) inner = style.visibility === "hidden" ? "" : inlineSvg(element, rect);
    else if (element instanceof HTMLImageElement) inner = style.visibility === "hidden" ? "" : imageOf(element, rect);
    else {
      const items: { key: number; markup: string }[] = [];
      for (const which of ["::before", "::after"] as const) {
        const markup = pseudoOf(element, which, rect);
        if (markup !== "") items.push({ key: stackKey(element, which), markup });
      }
      // ::before comes first among equals and ::after last, whatever their keys.
      const after = items.filter((item) => item.markup.startsWith('<g data-el="after"'));
      const before = items.filter((item) => !after.includes(item));
      const content: { key: number; markup: string }[] = [];
      const heldAround = heldCells;
      if (element instanceof HTMLTableElement) heldCells = [];
      for (const child of element.childNodes) {
        if (child instanceof Text) {
          if (child.data.trim() !== "") content.push({ key: 0, markup: textOf(child, style) });
        } else if (child instanceof Element) {
          const held = child instanceof HTMLTableCellElement && getComputedStyle(child).position === "sticky";
          (held ? heldCells : content).push({ key: stackKey(child), markup: walk(child) });
        }
      }
      if (element instanceof HTMLTableElement) {
        content.push(...heldCells);
        heldCells = heldAround;
      }
      const ordered = [...before, ...content, ...after];
      ordered.sort((a, b) => a.key - b.key);
      if (element instanceof HTMLSelectElement) ordered.push({ key: 0, markup: controlText(element, style, rect) });
      if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
        if (["checkbox", "radio", "range", "file", "color"].includes((element as HTMLInputElement).type))
          note(`${(element as HTMLInputElement).type} control not drawn`);
        else ordered.push({ key: 0, markup: controlText(element, style, rect) });
      }
      inner = ordered.map((item) => item.markup).join("");
    }
    ctx.shift = shiftAround;
    const box = paintBox(style, x, y, rect.width, rect.height);
    if (style.backdropFilter !== "none") note("backdrop blur not drawn");
    if (style.maskImage !== "none") note("mask not drawn");
    if (box === "" && inner === "") return "";
    const clipped = clipX || clipY;
    let overflowClip = "";
    if (clipped && inner !== "" && rect.width > 0 && rect.height > 0) {
      const bt = Number.parseFloat(style.borderTopWidth);
      const bl = Number.parseFloat(style.borderLeftWidth);
      const bw = rect.width - bl - Number.parseFloat(style.borderRightWidth);
      const bh = rect.height - bt - Number.parseFloat(style.borderBottomWidth);
      const id = `c${String(next())}`;
      // An axis that is not clipped stays open, so a shadow or a glow that reaches past that edge is still drawn.
      const open = 100_000;
      const inside =
        clipX && clipY
          ? shapeAttributes(x + bl, y + bt, bw, bh, cornersOf(style, rect.width, rect.height))
          : {
              tag: "rect",
              attributes: `x="${num(clipX ? x + bl : -open)}" y="${num(clipY ? y + bt : -open)}" width="${num(clipX ? bw : 2 * open)}" height="${num(clipY ? bh : 2 * open)}"`,
            };
      defs.push(`<clipPath id="${id}"><${inside.tag} ${inside.attributes}/></clipPath>`);
      overflowClip = ` clip-path="url(#${id})"`;
    }
    const label =
      typeof element.className === "string" && element.className.trim() !== ""
        ? element.className.trim()
        : element.tagName.toLowerCase();
    const kind = label.split(/\s+/)[0] ?? label;
    const attributes = `id="${esc(layerId(element, kind))}" data-el="${esc(kind)}"${opacity < 1 ? ` opacity="${num(opacity)}"` : ""}${clip.attribute}`;
    const body = overflowClip === "" ? `${box}${inner}` : `${box}<g${overflowClip}>${inner}</g>`;
    return `<g ${attributes}>${body}</g>`;
  };

  const page = getComputedStyle(document.body).backgroundColor;
  const backdrop =
    colour(page) ?? colour(getComputedStyle(document.documentElement).backgroundColor) ?? "rgb(255,255,255)";
  let body = view?.overlayOnly === true ? "" : walk(document.body);
  drawingTopLayer = true;
  for (const panel of document.querySelectorAll("dialog:modal")) {
    const veil = getComputedStyle(panel, "::backdrop");
    const tint = colour(veil.backgroundColor);
    if (veil.backdropFilter !== "none") note("backdrop blur not drawn");
    if (tint !== null)
      body += `<rect data-el="backdrop" x="${num(window.scrollX)}" y="${num(window.scrollY)}" width="${num(document.documentElement.getBoundingClientRect().width)}" height="${num(window.innerHeight)}" fill="${tint}"/>`;
    body += walk(panel);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" style="-webkit-font-smoothing:antialiased" width="${String(width)}" height="${String(height)}" viewBox="${String(view?.x ?? 0)} ${String(view?.y ?? 0)} ${String(width)} ${String(height)}">
<style>${fontCss}</style>
<defs>${defs.join("")}</defs>
${view?.overlayOnly === true ? "" : `<rect data-el="page" x="${String(view?.x ?? 0)}" y="${String(view?.y ?? 0)}" width="${String(width)}" height="${String(height)}" fill="${backdrop}"/>\n`}${body}
</svg>
`;
  // One element to a line, so a file can be read, searched and edited line by line.
  return { svg: svg.replace(/></g, ">\n<"), notes };
}
