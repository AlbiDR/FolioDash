// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { family, matrixOf, num, onDots, type Context } from "./context.ts";

/** Inline <svg> elements and images. */
export function makeInline(ctx: Context, colour: (css: string) => string | null) {
  const { note, next } = ctx;
  // ---- inline SVG and images
  const SVG_PROPERTIES = [
    "fill",
    "fill-opacity",
    "fill-rule",
    "stroke",
    "stroke-width",
    "stroke-opacity",
    "stroke-dasharray",
    "stroke-dashoffset",
    "stroke-linecap",
    "stroke-linejoin",
    "stroke-miterlimit",
    "opacity",
    "stop-color",
    "stop-opacity",
    "font-family",
    "font-size",
    "font-weight",
    "letter-spacing",
    "text-anchor",
    "dominant-baseline",
    "paint-order",
    "clip-path",
    "mask",
    "filter",
  ] as const;
  /** What an SVG element has without being told, so the baked style says only what differs. */
  const SVG_DEFAULTS: Readonly<Record<string, string>> = {
    "fill-opacity": "1",
    "fill-rule": "nonzero",
    "stroke-opacity": "1",
    "stroke-dasharray": "none",
    "stroke-dashoffset": "0px",
    "stroke-linecap": "butt",
    "stroke-linejoin": "miter",
    "stroke-miterlimit": "4",
    opacity: "1",
    "stop-opacity": "1",
    "letter-spacing": "normal",
    "text-anchor": "start",
    "dominant-baseline": "auto",
    "paint-order": "normal",
    stroke: "none",
    "stroke-width": "1px",
    "clip-path": "none",
    mask: "none",
    filter: "none",
  };
  const TEXT_ONLY = new Set([
    "font-family",
    "font-size",
    "font-weight",
    "letter-spacing",
    "text-anchor",
    "dominant-baseline",
  ]);
  const bakeStyles = (original: Element, copy: Element): void => {
    const style = getComputedStyle(original);
    if (style.display === "none") {
      copy.remove();
      return;
    }
    const baked: string[] = [];
    const isText = /^(text|tspan|textPath)$/.test(original.localName);
    const isStop = original.localName === "stop";
    for (const property of SVG_PROPERTIES) {
      if (
        (TEXT_ONLY.has(property) && !isText) ||
        ((property === "stop-color" || property === "stop-opacity") && !isStop)
      )
        continue;
      // A reference is written as url(#id): an id in quotes would not survive the style attribute.
      const value = style.getPropertyValue(property).replace(/url\("?([^")]+)"?\)/g, "url($1)");
      if (SVG_DEFAULTS[property] === value) continue;
      baked.push(`${property}:${property === "font-family" ? family(value) : value}`);
    }
    const { width = 0, height = 0 } = original instanceof SVGGraphicsElement ? original.getBBox() : {};
    // The picture as a whole is turned by the group around it (inlineSvg), because an <svg> inside another cannot be.
    const matrix = original instanceof SVGSVGElement ? null : matrixOf(style, width, height);
    if (matrix !== null) {
      baked.push(`transform:${matrix.toString()}`, `transform-origin:${style.transformOrigin}`);
      if (style.transformBox !== "view-box") baked.push(`transform-box:${style.transformBox}`);
    }
    // Colours are spelled out as rgb(): a custom property or currentColor would mean nothing once the file leaves the page.
    copy.setAttribute(
      "style",
      baked
        .map((entry) => {
          const [property = "", ...rest] = entry.split(":");
          const value = rest.join(":");
          const colourProperty = property === "fill" || property === "stroke" || property === "stop-color";
          return `${property}:${colourProperty && !value.startsWith("url(") ? (colour(value) ?? "none") : value}`;
        })
        .join(";"),
    );
    copy.removeAttribute("class");
    const originals = [...original.children];
    const copies = [...copy.children];
    originals.forEach((child, index) => {
      const twin = copies[index];
      if (twin !== undefined) bakeStyles(child, twin);
    });
  };
  const inlineSvg = (svg: SVGSVGElement, rect: DOMRect): string => {
    const copy = svg.cloneNode(true) as SVGSVGElement;
    bakeStyles(svg, copy);
    for (const use of [...copy.querySelectorAll("use")]) {
      const target = (use.getAttribute("href") ?? "").replace(/^#/, "");
      const source = target === "" ? null : document.getElementById(target);
      if (source !== null) use.replaceWith(source.cloneNode(true));
      else note("svg <use> without a target");
    }
    // The rectangle on the page is the one around the turned picture; its middle is the same.
    const own = getComputedStyle(svg);
    const matrix = matrixOf(own, rect.width, rect.height);
    const width = matrix === null ? rect.width : Number.parseFloat(own.width);
    const height = matrix === null ? rect.height : Number.parseFloat(own.height);
    const middleX = rect.left + window.scrollX + rect.width / 2;
    const middleY = rect.top + window.scrollY + rect.height / 2;
    const box = onDots(middleX - width / 2, middleY - height / 2, width, height);
    copy.setAttribute("x", num(box.x));
    copy.setAttribute("y", num(box.y));
    copy.setAttribute("width", num(box.w));
    copy.setAttribute("height", num(box.h));
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.removeAttribute("class");
    // Ids inside the picture stay unique across the page.
    const prefix = `s${String(next())}-`;
    let markup = new XMLSerializer().serializeToString(copy);
    const ids = [...markup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1] ?? "");
    for (const id of ids)
      markup = markup.split(`"${id}"`).join(`"${prefix}${id}"`).split(`#${id})`).join(`#${prefix}${id})`);
    if (matrix === null) return markup;
    const turn = [matrix.a, matrix.b, matrix.c, matrix.d, 0, 0].map(num).join(" ");
    return `<g transform="translate(${num(middleX)} ${num(middleY)}) matrix(${turn}) translate(${num(-middleX)} ${num(-middleY)})">${markup}</g>`;
  };
  const imageOf = (image: HTMLImageElement, rect: DOMRect): string => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext("2d")?.drawImage(image, 0, 0);
      return `<image x="${num(rect.left + window.scrollX)}" y="${num(rect.top + window.scrollY)}" width="${num(rect.width)}" height="${num(rect.height)}" href="${canvas.toDataURL("image/png")}"/>`;
    } catch {
      note("image not readable");
      return "";
    }
  };

  return { inlineSvg, imageOf };
}
