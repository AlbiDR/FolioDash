// How a part learns its own width (docs/design/ui-system.md, UI-40): a page or a long list says it with `useRoom`, and only
// the small parts named here are size containers. Safari's engine decides the style of everything in a size container anew at
// each pixel its width changes (docs/design/motion-layer.md, "Layout changes"). Pure functions; style.ts runs them.

/** The size containers there are, by name. Each holds at most about 150 elements on the long demo, measured 2027-01-02. */
export const SMALL_PARTS: readonly string[] = [
  "banner-text",
  "change",
  "chart-controls",
  "chart-readout",
  "checkpoint-card",
  "checkpoint-list-card",
  "checkpoints",
  "day-item",
  "day-label",
  "demo-picker",
  "detail-dialog-header",
  "expense-averages",
  "expense-editor",
  "fund-history",
  "holding-box",
  "manual-entry",
  "nav",
  "pick-many",
  "statement-fix",
  "statement-table",
  "topbar",
  "value-card",
];

interface SourceFile {
  readonly path: string;
  readonly text: string;
}

const CONTAINER = /(?<![\w-])container(-type)?\s*:\s*([^;}]+)/gu;
const USES_ROOM = /\buseRoom\(\s*[\w.]+,\s*"([\w-]+)",\s*(\w+)\s*\)/gu;
const ASKS_ROOM = /style\(--([\w-]+?)-from-(\d+)\b/gu;
const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//gu, "");

/** Rule `size-container`: a size container that is not a small part of the list, one without a name, or a name of the list that is gone. */
export function sizeContainerProblems(stylesheets: readonly SourceFile[]): string[] {
  const problems: string[] = [];
  const found = new Set<string>();
  for (const { path, text } of stylesheets) {
    for (const [, type, value = ""] of withoutComments(text).matchAll(CONTAINER)) {
      if (!/(?:^|[\s/])(?:inline-)?size$/u.test(value.trim())) continue;
      const name = type === undefined ? (value.split("/")[0] ?? "").trim() : "";
      found.add(name);
      if (!SMALL_PARTS.includes(name)) problems.push(`size-container ${path} ${name === "" ? "(no name)" : name}`);
    }
  }
  for (const name of SMALL_PARTS) if (!found.has(name)) problems.push(`size-container ${name} is on the list and gone`);
  return problems.sort();
}

/** Rule `room-width`: a stylesheet asks for a width its part never says, or a part says one nobody asks for. */
export function roomWidthProblems(stylesheets: readonly SourceFile[], scripts: readonly SourceFile[]): string[] {
  const asked = new Set<string>();
  for (const { text } of stylesheets)
    for (const [, name, from] of withoutComments(text).matchAll(ASKS_ROOM))
      asked.add(`${String(name)} ${String(from)}`);
  const said = new Set<string>();
  for (const { path, text } of scripts) {
    if (/\.test\.tsx?$/u.test(path)) continue;
    for (const [, name, list] of text.matchAll(USES_ROOM)) {
      const widths = new RegExp(`\\bconst ${String(list)} = \\[([^\\]]*)\\]`, "u").exec(text)?.[1] ?? "";
      for (const [width] of widths.matchAll(/\d+/gu)) said.add(`${String(name)} ${width}`);
    }
  }
  return [
    ...[...asked].filter((width) => !said.has(width)).map((width) => `room-width ${width} is asked for and never said`),
    ...[...said].filter((width) => !asked.has(width)).map((width) => `room-width ${width} is said and never asked for`),
  ].sort();
}
