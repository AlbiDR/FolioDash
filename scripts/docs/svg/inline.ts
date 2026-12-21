// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { family, num, type Context } from "./context.ts";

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
    if (style.transform !== "none")
      baked.push(`transform:${style.transform}`, `transform-origin:${style.transformOrigin}`);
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
    copy.setAttribute("x", num(rect.left + window.scrollX));
    copy.setAttribute("y", num(rect.top + window.scrollY));
    copy.setAttribute("width", num(rect.width));
    copy.setAttribute("height", num(rect.height));
    copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    copy.removeAttribute("class");
    // Ids inside the picture stay unique across the page.
    const prefix = `s${String(next())}-`;
    let markup = new XMLSerializer().serializeToString(copy);
    const ids = [...markup.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1] ?? "");
    for (const id of ids)
      markup = markup.split(`"${id}"`).join(`"${prefix}${id}"`).split(`#${id})`).join(`#${prefix}${id})`);
    return markup;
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
