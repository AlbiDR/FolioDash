// Part of the page-to-SVG converter (see export-page.ts). Bundled into one script for the page by capture-svg.ts.
import { esc, num, type Context } from "./context.ts";

/** ::before and ::after boxes that paint something: a line, a strip, a rotated chevron, an icon cut out with a mask. */
export function makePseudo(
  ctx: Context,
  colour: (css: string) => string | null,
  paintBox: (style: CSSStyleDeclaration, x: number, y: number, w: number, h: number) => string,
  text: {
    readonly ascentOf: (style: CSSStyleDeclaration) => number;
    readonly textStyle: (style: CSSStyleDeclaration, fill: string) => string;
  },
) {
  const { note } = ctx;

  const painted = (style: CSSStyleDeclaration): boolean =>
    colour(style.backgroundColor) !== null ||
    style.backgroundImage !== "none" ||
    style.boxShadow !== "none" ||
    style.maskImage !== "none" ||
    [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth].some(
      (value) => Number.parseFloat(value) > 0,
    );

  const pixels = (value: string): number | null => (value.endsWith("px") ? Number.parseFloat(value) : null);

  /** Where the pseudo-element's box is: absolute ones from the nearest positioned ancestor, others at the start or end of the content. */
  const boxOf = (
    element: Element,
    which: "::before" | "::after",
    style: CSSStyleDeclaration,
    rect: DOMRect,
  ): { x: number; y: number; w: number; h: number } | null => {
    const w = Number.parseFloat(style.width);
    const h = Number.parseFloat(style.height);
    if (!(w > 0 && h > 0)) return null;
    const own = getComputedStyle(element);
    const contentX =
      rect.left + window.scrollX + Number.parseFloat(own.borderLeftWidth) + Number.parseFloat(own.paddingLeft);
    const contentY =
      rect.top + window.scrollY + Number.parseFloat(own.borderTopWidth) + Number.parseFloat(own.paddingTop);
    const contentH =
      rect.height -
      Number.parseFloat(own.borderTopWidth) -
      Number.parseFloat(own.borderBottomWidth) -
      Number.parseFloat(own.paddingTop) -
      Number.parseFloat(own.paddingBottom);
    if (style.position !== "absolute" && style.position !== "fixed")
      return { x: contentX, y: which === "::before" ? contentY : contentY + contentH - h, w, h };
    let block: Element | null = element;
    while (block !== null && getComputedStyle(block).position === "static") block = block.parentElement;
    const blockRect = block?.getBoundingClientRect();
    const blockStyle = block === null ? undefined : getComputedStyle(block);
    const bx =
      blockRect === undefined
        ? 0
        : blockRect.left + window.scrollX + Number.parseFloat(blockStyle?.borderLeftWidth ?? "0");
    const by =
      blockRect === undefined
        ? 0
        : blockRect.top + window.scrollY + Number.parseFloat(blockStyle?.borderTopWidth ?? "0");
    const bw =
      blockRect === undefined
        ? document.documentElement.clientWidth
        : blockRect.width -
          Number.parseFloat(blockStyle?.borderLeftWidth ?? "0") -
          Number.parseFloat(blockStyle?.borderRightWidth ?? "0");
    const bh =
      blockRect === undefined
        ? document.documentElement.scrollHeight
        : blockRect.height -
          Number.parseFloat(blockStyle?.borderTopWidth ?? "0") -
          Number.parseFloat(blockStyle?.borderBottomWidth ?? "0");
    const left = pixels(style.left);
    const right = pixels(style.right);
    const top = pixels(style.top);
    const bottom = pixels(style.bottom);
    const marginLeft = Number.parseFloat(style.marginLeft) || 0;
    const marginTop = Number.parseFloat(style.marginTop) || 0;
    return {
      x: (left !== null ? bx + left : right !== null ? bx + bw - right - w : contentX) + marginLeft,
      y: (top !== null ? by + top : bottom !== null ? by + bh - bottom - h : contentY) + marginTop,
      w,
      h,
    };
  };

  /** An icon cut out of a background colour by a mask image: the mask's own SVG, filled with that colour. */
  const maskedIcon = (style: CSSStyleDeclaration, tint: string, x: number, y: number, w: number, h: number): string => {
    const match = /^url\("?data:image\/svg\+xml(;base64)?,([^"]*)"?\)/.exec(style.maskImage);
    if (match?.[2] === undefined) {
      note("mask image not drawn");
      return "";
    }
    const text = match[1] === undefined ? decodeURIComponent(match[2]) : atob(match[2]);
    const icon = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
    if (icon.localName !== "svg") {
      note("mask image not drawn");
      return "";
    }
    icon.setAttribute("x", num(x));
    icon.setAttribute("y", num(y));
    icon.setAttribute("width", num(w));
    icon.setAttribute("height", num(h));
    if (!icon.hasAttribute("fill")) icon.setAttribute("fill", tint);
    return new XMLSerializer().serializeToString(icon);
  };

  /** Generated text (a label from `content`) as one line in its box: the app's small captions are drawn this way. */
  const textBox = (
    which: "::before" | "::after",
    words: string,
    style: CSSStyleDeclaration,
    box: { x: number; y: number; w: number; h: number },
  ): string => {
    const fill = colour(style.color);
    if (fill === null) return "";
    const shown =
      style.textTransform === "uppercase"
        ? words.toUpperCase()
        : style.textTransform === "lowercase"
          ? words.toLowerCase()
          : words;
    const ascent = text.ascentOf(style);
    const descent = Number.parseFloat(style.fontSize) * 0.25;
    const baseline = box.y + (box.h - (ascent + descent)) / 2 + ascent;
    const align =
      style.textAlign === "right" || style.textAlign === "end"
        ? "end"
        : style.textAlign === "center"
          ? "middle"
          : "start";
    const left = align === "start" ? box.x : align === "end" ? box.x + box.w : box.x + box.w / 2;
    const anchor = align === "start" ? "" : ` text-anchor="${align}"`;
    const safe = esc(shown);
    return `<g data-el="${which === "::before" ? "before" : "after"}"><text xml:space="preserve" x="${num(left)}" y="${num(baseline)}"${anchor} style="${esc(text.textStyle(style, fill))}">${safe}</text></g>`;
  };

  const pseudoOf = (element: Element, which: "::before" | "::after", rect: DOMRect): string => {
    const style = getComputedStyle(element, which);
    if (
      style.content === "none" ||
      style.content === "normal" ||
      style.display === "none" ||
      style.visibility === "hidden"
    )
      return "";
    const box = boxOf(element, which, style, rect);
    if (!painted(style)) {
      const words = /^"(.+)"$/s.exec(style.content)?.[1];
      if (words === undefined) return "";
      if (box === null) {
        if (Number.parseFloat(style.height) > 0) note(`${which} text not drawn`);
        return "";
      }
      return textBox(which, words, style, box);
    }
    if (box === null) return "";
    const tint = colour(style.backgroundColor);
    let markup =
      style.maskImage !== "none"
        ? tint === null
          ? ""
          : maskedIcon(style, tint, box.x, box.y, box.w, box.h)
        : paintBox(style, box.x, box.y, box.w, box.h);
    if (markup !== "" && style.transform !== "none") {
      const matrix = new DOMMatrixReadOnly(style.transform);
      const [ox = 0, oy = 0] = style.transformOrigin.split(" ").map((value) => Number.parseFloat(value));
      const px = box.x + ox;
      const py = box.y + oy;
      markup = `<g transform="translate(${num(px)} ${num(py)}) matrix(${[matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].map(num).join(" ")}) translate(${num(-px)} ${num(-py)})">${markup}</g>`;
    }
    return markup === "" ? "" : `<g data-el="${which === "::before" ? "before" : "after"}">${markup}</g>`;
  };

  return { pseudoOf };
}
