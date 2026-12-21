// Puts several exported pages (phone and desktop, light and dark) into one SVG, side by side, so a redesign is done on
// all of them in one file and one cannot be forgotten. Each page keeps its own coordinates inside a group named
// after it, cut to its own rectangle; its ids are prefixed so two pages never share one. Pure string work: the pages come from export-page.ts.

export interface Panel {
  /** Names the panel's group and prefixes its ids, e.g. `phone` or `desktop-light`. */
  readonly id: string;
  /** Shown above the panel, e.g. `Phone, 390 px, dark`. */
  readonly label: string;
  /** Blocks (a theme, say) sit side by side, left to right. */
  readonly block: number;
  /** Within a block, panels with the same row sit side by side and rows stack top to bottom. */
  readonly row: number;
  /** The exported SVG of the page. */
  readonly svg: string;
}

const GAP = 120;
const HEADER = 64;
const MARGIN = 80;
/** Readable on a white and on a black background, since the file has none of its own. */
const LABEL = "#8a8a8a";

const root = /^<svg\b([^>]*)>/u;
const style = /<style>[\s\S]*?<\/style>/u;
const attribute = (tag: string, name: string): string => new RegExp(`\\b${name}="([^"]*)"`, "u").exec(tag)?.[1] ?? "";

/** The ids a page defines, so each can be renamed along with everything that points at it. */
function idsOf(svg: string): Set<string> {
  return new Set([...svg.matchAll(/\bid="([^"]*)"/gu)].map((match) => match[1] ?? ""));
}

/** Prefixes every id in `body` and each `url(#id)` and `href="#id"` that points at one. */
export function prefixIds(body: string, prefix: string): string {
  const ids = idsOf(body);
  return body
    .replace(/\bid="([^"]*)"/gu, (_whole, id: string) => `id="${prefix}-${id}"`)
    .replace(/url\(#([^)]*)\)/gu, (whole, id: string) => (ids.has(id) ? `url(#${prefix}-${id})` : whole))
    .replace(/\b(xlink:)?href="#([^"]*)"/gu, (whole, xlink: string | undefined, id: string) =>
      ids.has(id) ? `${xlink ?? ""}href="#${prefix}-${id}"` : whole,
    );
}

/** The references in `svg` that point at an id nobody defines (an empty list for a sound file). */
export function brokenReferences(svg: string): string[] {
  const ids = idsOf(svg);
  const used = [
    ...[...svg.matchAll(/url\(#([^)]*)\)/gu)].map((match) => match[1] ?? ""),
    ...[...svg.matchAll(/\bhref="#([^"]*)"/gu)].map((match) => match[1] ?? ""),
  ];
  return [...new Set(used.filter((id) => !ids.has(id)))];
}

const escapeText = (text: string): string => text.replace(/&/gu, "&amp;").replace(/</gu, "&lt;");

/** One SVG holding every panel: blocks left to right, rows top to bottom, panels left to right, each under its label, on a transparent canvas. */
export function combinePanels(panels: readonly Panel[]): {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
  /** Where each panel sits in the file, in the order given. */
  readonly boxes: readonly {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  }[];
} {
  if (panels.length === 0) throw new Error("There is nothing to combine.");
  const parsed = panels.map((panel) => {
    const tag = root.exec(panel.svg)?.[0];
    if (tag === undefined || (!panel.svg.endsWith("</svg>\n") && !panel.svg.endsWith("</svg>")))
      throw new Error(`Panel ${panel.id} is not an exported page.`);
    const width = Number(attribute(tag, "width"));
    const height = Number(attribute(tag, "height"));
    // A popup is a window onto a scrolled page: its coordinates start at the viewBox's corner, not at zero.
    const [minX = 0, minY = 0] = attribute(tag, "viewBox").split(/\s+/u).map(Number);
    const fonts = style.exec(panel.svg)?.[0] ?? "";
    const inner = panel.svg.slice(tag.length, panel.svg.lastIndexOf("</svg>")).replace(style, "").trim();
    return { panel, width, height, minX, minY, fonts, inner };
  });
  const blocks = [...new Set(panels.map((panel) => panel.block))].sort((a, b) => a - b);
  let blockX = MARGIN;
  let canvasHeight = 0;
  const parts: string[] = [];
  const defs: string[] = [];
  const placed = new Map<string, { x: number; y: number; width: number; height: number }>();
  for (const block of blocks) {
    const inBlock = parsed.filter((entry) => entry.panel.block === block);
    const rows = [...new Set(inBlock.map((entry) => entry.panel.row))].sort((a, b) => a - b);
    let y = MARGIN;
    let blockWidth = 0;
    for (const row of rows) {
      const members = inBlock.filter((entry) => entry.panel.row === row);
      let x = blockX;
      for (const entry of members) {
        const top = y + HEADER;
        const id = entry.panel.id;
        parts.push(
          `<text id="${id}-label" x="${String(x)}" y="${String(y + HEADER - 20)}" style="font-family:Inter, sans-serif;font-size:28px;font-weight:600;fill:${LABEL}">${escapeText(entry.panel.label)}</text>`,
          // The clip is in the file's own coordinates and the page moves inside it: a clip on the moved group is read by
          // some editors in the wrong space, which empties the panel.
          `<g id="${id}" clip-path="url(#${id}-bounds)">`,
          `<g id="${id}-screen" transform="translate(${String(x - entry.minX)} ${String(top - entry.minY)})">`,
          prefixIds(entry.inner, id),
          "</g>",
          "</g>",
        );
        defs.push(
          `<clipPath id="${id}-bounds"><rect x="${String(x)}" y="${String(top)}" width="${String(entry.width)}" height="${String(entry.height)}"/></clipPath>`,
        );
        placed.set(id, { x, y: top, width: entry.width, height: entry.height });
        x += entry.width + GAP;
      }
      blockWidth = Math.max(blockWidth, x - GAP - blockX);
      y += HEADER + Math.max(...members.map((entry) => entry.height)) + GAP;
    }
    canvasHeight = Math.max(canvasHeight, y - GAP + MARGIN);
    blockX += blockWidth + GAP * 2;
  }
  const canvasWidth = blockX - GAP * 2 + MARGIN;
  const width = canvasWidth;
  const height = canvasHeight;
  const fonts = parsed[0]?.fonts ?? "";
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" style="-webkit-font-smoothing:antialiased" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">`,
    fonts,
    `<defs>${defs.join("")}</defs>`,
    ...parts,
    "</svg>",
    "",
  ].join("\n");
  return {
    svg,
    width,
    height,
    boxes: panels.map((panel) => placed.get(panel.id) ?? { x: 0, y: 0, width: 0, height: 0 }),
  };
}
