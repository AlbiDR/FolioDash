// A small reader for the plain HTML pages of the web interface (the privacy page and the site verification file),
// which are not JSX and so cannot go through the source parser. It lists every element with its attributes, its
// own text and whether it sits inside an `<svg>`. It reads well-formed pages written by hand in this repository; it
// is not a general HTML parser.

export interface HtmlElement {
  readonly tag: string;
  /** Attribute values as written, quotes included; an attribute with no value reads "true". */
  readonly attributes: ReadonlyMap<string, string>;
  readonly start: number;
  readonly end: number;
  /** The text directly inside the element, between its child elements, each piece trimmed and none empty. */
  readonly textParts: readonly string[];
  readonly insideSvg: boolean;
}

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);
const TOKEN =
  /<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1\s*>|<(\/?)([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ATTRIBUTE = /([^\s=/"'>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g;

interface Open {
  readonly tag: string;
  readonly element: { end: number; readonly parts: string[] };
}

export function htmlElements(text: string): HtmlElement[] {
  const elements: HtmlElement[] = [];
  const open: Open[] = [];
  let cursor = 0;
  const addText = (until: number): void => {
    const piece = text.slice(cursor, until).trim();
    const top = open.at(-1);
    if (piece !== "" && top !== undefined) top.element.parts.push(piece);
  };
  for (const match of text.matchAll(TOKEN)) {
    addText(match.index);
    cursor = match.index + match[0].length;
    const [whole, , closing, name, rest] = match;
    if (name === undefined) continue;
    const tag = name.toLowerCase();
    if (closing === "/") {
      const index = open.findLastIndex((item) => item.tag === tag);
      if (index >= 0) {
        for (const item of open.splice(index)) item.element.end = cursor;
      }
      continue;
    }
    const attributes = new Map<string, string>();
    for (const attribute of (rest ?? "").matchAll(ATTRIBUTE)) {
      if (attribute[1] !== undefined && attribute[1] !== "/") attributes.set(attribute[1], attribute[2] ?? "true");
    }
    const element = { end: cursor, parts: [] as string[] };
    const insideSvg = tag === "svg" || open.some((item) => item.tag === "svg");
    elements.push({
      tag,
      attributes,
      start: match.index,
      get end() {
        return element.end;
      },
      get textParts() {
        return element.parts;
      },
      insideSvg,
    });
    if (!VOID.has(tag) && !whole.endsWith("/>")) open.push({ tag, element });
  }
  return elements;
}
