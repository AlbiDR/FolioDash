import { createHash } from "node:crypto";
import { htmlElements } from "../../lib/html-elements.ts";
import { is, parseSource, walk } from "../../lib/source-ast.ts";

export interface InteractionSource {
  readonly file: string;
  readonly text: string;
}
export interface InteractionEntry {
  readonly id: string;
  readonly file: string;
  readonly line: number;
  readonly element: string;
  readonly family: string;
  readonly label: string;
}

/** One element that might be a control, read from either kind of source. */
interface Site {
  readonly tag: string;
  readonly attributes: ReadonlyMap<string, string>;
  /** The element as written, from its opening tag to its closing tag. */
  readonly signature: string;
  readonly line: number;
  readonly insideSvg: boolean;
  readonly textParts: readonly string[];
}

/** The shared buttons, each counted where it is used as the element it draws, so every action stays in the inventory. */
const DRAWN_AS: ReadonlyMap<string, string> = new Map([
  ["Button", "button"],
  ["IconButton", "button"],
]);

/** Every element of a TSX file, with its own text pieces. */
function jsxSites(file: string, text: string): Site[] {
  const source = parseSource(file, text);
  const sites: Site[] = [];
  walk(source.program, (node, ancestors) => {
    if (!is(node, "JSXElement")) return;
    const { openingElement } = node;
    const name = source.textOf(openingElement.name);
    sites.push({
      tag: DRAWN_AS.get(name) ?? name,
      attributes: new Map(
        openingElement.attributes.flatMap((attribute) =>
          is(attribute, "JSXAttribute")
            ? [
                [
                  source.textOf(attribute.name),
                  attribute.value === null ? "true" : source.textOf(attribute.value),
                ] as const,
              ]
            : [],
        ),
      ),
      signature: source.textOf(node),
      line: source.lineAt(openingElement.start),
      insideSvg:
        name === "svg" ||
        ancestors.some(
          (ancestor) => is(ancestor, "JSXElement") && source.textOf(ancestor.openingElement.name) === "svg",
        ),
      textParts: node.children.flatMap((child) =>
        is(child, "JSXText") ? [(child.raw ?? child.value).trim()].filter(Boolean) : [],
      ),
    });
  });
  return sites;
}

/** Every element of a plain HTML page. */
function htmlSites(text: string): Site[] {
  return htmlElements(text).map((element) => ({
    tag: element.tag,
    attributes: element.attributes,
    signature: text.slice(element.start, element.end),
    line: text.slice(0, element.start).split("\n").length,
    insideSvg: element.insideSvg,
    textParts: element.textParts,
  }));
}

/** Source discovery includes conditional controls, repeated templates, custom click targets and SVG marks.
 * This is inventory coverage, never evidence that a control's motion was visually reviewed. */
export function discoverInteractions(sources: readonly InteractionSource[]): InteractionEntry[] {
  const entries: InteractionEntry[] = [];
  for (const { file, text } of sources) {
    const occurrences = new Map<string, number>();
    for (const site of file.endsWith(".html") ? htmlSites(text) : jsxSites(file, text)) {
      const { tag, attributes } = site;
      const attr = (name: string): string => (attributes.get(name) ?? "").replace(/^["']|["']$/g, "");
      const role = attr("role");
      const native =
        ["button", "input", "select", "textarea", "summary"].includes(tag) || (tag === "a" && attributes.has("href"));
      const custom =
        /^(button|tab|switch|checkbox|radio|menuitem|option|slider|link)$/.test(role) || attributes.has("onClick");
      const scroll = attributes.has("tabIndex") && !/^(?:\{-1\}|"-1")$/.test(attr("tabIndex"));
      const inspection = attributes.has("onPointerMove") || attributes.has("onPointerDown");
      if (
        !/^[a-z]/.test(tag) ||
        !(native || custom || scroll || inspection) ||
        (tag === "input" && attr("type") === "hidden")
      )
        continue;
      let family = "action";
      if (inspection && tag === "svg") family = "chart-inspection";
      else if (site.insideSvg) family = "chart-mark";
      else if (tag === "input")
        family = ["checkbox", "radio"].includes(attr("type"))
          ? "choice"
          : attr("type") === "range"
            ? "slider"
            : "field";
      else if (["select", "textarea"].includes(tag)) family = "field";
      else if (!native && !custom && scroll) family = "scroll-region";
      else if (file.endsWith("range-selector.tsx") && tag === "button") family = "period-option";
      // A modal dialog's own click is a press on the dimmed page around its panel, which closes it.
      else if (tag === "dialog" && attributes.has("onClick")) family = "dialog-backdrop";
      else if (!native && !/^(button|tab|switch|checkbox|radio|menuitem|option|slider|link)$/.test(role))
        family = "unclassified";
      const hash = createHash("sha256")
        .update(`${file}:${site.signature.replace(/\s+/g, " ")}`)
        .digest("hex")
        .slice(0, 12);
      const occurrence = (occurrences.get(hash) ?? 0) + 1;
      occurrences.set(hash, occurrence);
      const label =
        attr("aria-label") ||
        attr("label") ||
        site.textParts.join(" ") ||
        attr("id") ||
        attr("class") ||
        "Dynamic label; inspect owning component";
      entries.push({
        id: `${hash}-${String(occurrence)}`,
        file,
        line: site.line,
        element: tag,
        family,
        label: attr("href").startsWith("mailto:") ? "Contact email" : label.replace(/\s+/g, " ").slice(0, 85),
      });
    }
  }
  return entries.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

export function inventoryTable(
  entries: readonly InteractionEntry[],
  reviews: ReadonlyMap<string, string> = new Map(),
): string {
  const escape = (value: string): string => value.replaceAll("|", "&#124;").replaceAll("`", "'");
  return [
    "| ID | Source | Element / family | Control or context | State review |",
    "|---|---|---|---|---|",
    ...entries.map(
      (entry) =>
        `| ${entry.id} | [${entry.file.split("/").at(-1) ?? entry.file}:${String(entry.line)}](../../${entry.file}#L${String(entry.line)}) | ${entry.element} / ${entry.family} | ${escape(entry.label)} | ${escape(reviews.get(entry.id) ?? "SOURCE CLASSIFIED; STATES OPEN")} |`,
    ),
  ].join("\n");
}
