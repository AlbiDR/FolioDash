// Puts several exported pages (phone and desktop, light and dark) into one SVG, side by side, so a redesign is done on
// all of them in one file and one cannot be forgotten. Each page keeps its own coordinates inside a clipped group named
// after it; its ids are prefixed so two pages never share one. Pure string work: the pages come from export-page.ts.

export interface Panel {
  /** Names the panel's group and prefixes its ids, e.g. `phone` or `desktop-light`. */
  readonly id: string;
  /** Shown above the panel, e.g. `Phone, 390 px, dark`. */
  readonly label: string;
  /** Panels with the same row sit side by side; rows stack top to bottom. */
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

/** One SVG holding every panel: rows top to bottom, panels left to right, each under its label, on a transparent canvas. */
export function combinePanels(panels: readonly Panel[]): {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
} {
  if (panels.length === 0) throw new Error("There is nothing to combine.");
  const parsed = panels.map((panel) => {
    const tag = root.exec(panel.svg)?.[0];
    if (tag === undefined || (!panel.svg.endsWith("</svg>\n") && !panel.svg.endsWith("</svg>")))
      throw new Error(`Panel ${panel.id} is not an exported page.`);
    const width = Number(attribute(tag, "width"));
    const height = Number(attribute(tag, "height"));
    const fonts = style.exec(panel.svg)?.[0] ?? "";
    const inner = panel.svg.slice(tag.length, panel.svg.lastIndexOf("</svg>")).replace(style, "").trim();
    return { panel, width, height, fonts, inner };
  });
  const rows = [...new Set(panels.map((panel) => panel.row))].sort((a, b) => a - b);
  let y = MARGIN;
  let canvasWidth = 0;
  const parts: string[] = [];
  const defs: string[] = [];
  for (const row of rows) {
    const members = parsed.filter((entry) => entry.panel.row === row);
    let x = MARGIN;
    for (const entry of members) {
      const top = y + HEADER;
      const id = entry.panel.id;
      defs.push(
        `<clipPath id="${id}-bounds"><rect width="${String(entry.width)}" height="${String(entry.height)}"/></clipPath>`,
      );
      parts.push(
        `<text id="${id}-label" x="${String(x)}" y="${String(y + HEADER - 20)}" style="font-family:Inter, sans-serif;font-size:28px;font-weight:600;fill:${LABEL}">${escapeText(entry.panel.label)}</text>`,
        `<g id="${id}" transform="translate(${String(x)} ${String(top)})" clip-path="url(#${id}-bounds)">`,
        prefixIds(entry.inner, id),
        "</g>",
      );
      x += entry.width + GAP;
    }
    canvasWidth = Math.max(canvasWidth, x - GAP + MARGIN);
    y += HEADER + Math.max(...members.map((entry) => entry.height)) + GAP;
  }
  const width = canvasWidth;
  const height = y - GAP + MARGIN;
  const fonts = parsed[0]?.fonts ?? "";
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" style="-webkit-font-smoothing:antialiased" width="${String(width)}" height="${String(height)}" viewBox="0 0 ${String(width)} ${String(height)}">`,
    fonts,
    `<defs>${defs.join("")}</defs>`,
    ...parts,
    "</svg>",
    "",
  ].join("\n");
  return { svg, width, height };
}
