// Renders the component catalogue in docs/design/components.md from the source files themselves. Each building
// block describes itself where it is written: its doc comment says what it is, `@catalogue <group>` places it in the
// catalogue and `@instead <what>` names what it replaces. Pure, so `npm run docs:components` writes the catalogue and
// `npm run verify:docs` checks it is current and complete.

import ts from "typescript-6";

export interface SourceText {
  readonly path: string;
  readonly text: string;
}

export interface CatalogueEntry {
  readonly name: string;
  readonly group: string;
  readonly summary: string;
  readonly instead: string;
  readonly path: string;
  readonly builtFrom: readonly string[];
}

/** The catalogue's sections, in the order a screen is usually built. A group not listed here is refused. */
export const GROUPS: readonly { readonly name: string; readonly about: string }[] = [
  { name: "Fields and choices", about: "Everything a person types, picks, ticks or chooses a file with." },
  { name: "Actions", about: "Buttons that do something, and the rules that keep doing it safe." },
  { name: "Messages and status", about: "What the app tells the person, and the state something is in." },
  { name: "Layout and navigation", about: "Sections, disclosures, rows that lead elsewhere, and icons." },
  { name: "Amounts and privacy", about: "Figures that follow the privacy choice, and the gain and loss colours." },
  { name: "Charts", about: "The charts a screen places. Their internals stay inside `presentation/charts/`." },
  { name: "Words", about: "Sentences and counts that must read the same on every screen." },
  { name: "Behaviour", about: "Hooks for saving, checking, focus, locks and unsaved work." },
  { name: "Motion", about: "The shared motion primitives. Every motion goes through them (see the motion layer)." },
];

const WEB = "src/interfaces/web/";
/** Folders whose every file is a shared building block, so each must give the catalogue at least one entry. */
const REQUIRED_FOLDERS = [`${WEB}shared/controls/`, `${WEB}shared/hooks/`, `${WEB}presentation/`];

const isSource = (path: string): boolean =>
  /^src\/.*\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.endsWith(".d.ts");

/** Whether a file must have an entry: it sits directly in one of the required folders. */
export function isRequired(path: string): boolean {
  return REQUIRED_FOLDERS.some((folder) => path.startsWith(folder) && !path.slice(folder.length).includes("/"));
}

/** The first sentence of a description: what the reader needs to choose it. */
export function firstSentence(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  const match = /^(.+?[.!?])(?=\s+[A-Z`"(*]|$)/.exec(flat);
  return match?.[1] ?? flat;
}

function exportedName(statement: ts.Statement): string | undefined {
  const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
  if (modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) !== true) return undefined;
  if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) return statement.name?.text;
  if (ts.isVariableStatement(statement)) {
    const [declaration] = statement.declarationList.declarations;
    return declaration !== undefined && ts.isIdentifier(declaration.name) ? declaration.name.text : undefined;
  }
  return undefined;
}

const commentText = (comment: string | ts.NodeArray<ts.JSDocComment> | undefined): string =>
  (ts.getTextOfJSDocComment(comment) ?? "").replace(/\s+/g, " ").trim();

interface Use {
  readonly name: string;
  readonly from: string;
}

interface Parsed {
  /** Each entry, with every imported name it uses itself or through the file's own helpers. */
  readonly entries: (Omit<CatalogueEntry, "builtFrom"> & { readonly uses: readonly Use[] })[];
  readonly problems: readonly string[];
}

/** The name a top-level statement declares, exported or not. */
function declaredName(statement: ts.Statement): string | undefined {
  if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement)) return statement.name?.text;
  if (ts.isVariableStatement(statement)) {
    const [declaration] = statement.declarationList.declarations;
    return declaration !== undefined && ts.isIdentifier(declaration.name) ? declaration.name.text : undefined;
  }
  return undefined;
}

/** The imported names a statement uses, following the file's own unexported declarations it reaches. */
function usesOf(
  statement: ts.Statement,
  imports: ReadonlyMap<string, Use>,
  locals: ReadonlyMap<string, ts.Statement>,
): Use[] {
  const found = new Map<string, Use>();
  const visited = new Set<ts.Node>([statement]);
  const walk = (node: ts.Node): void => {
    if (ts.isIdentifier(node)) {
      const imported = imports.get(node.text);
      if (imported !== undefined) found.set(node.text, imported);
      const local = locals.get(node.text);
      if (local !== undefined && !visited.has(local)) {
        visited.add(local);
        walk(local);
      }
    }
    ts.forEachChild(node, walk);
  };
  walk(statement);
  return [...found.values()];
}

function resolveImport(from: string, specifier: string, known: ReadonlySet<string>): string | undefined {
  if (!specifier.startsWith(".")) return undefined;
  const parts = from.split("/").slice(0, -1);
  for (const part of specifier.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  const base = parts.join("/");
  return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((candidate) => known.has(candidate));
}

function parse(file: SourceText, known: ReadonlySet<string>): Parsed {
  const ast = ts.createSourceFile(file.path, file.text, ts.ScriptTarget.Latest, true);
  const entries: Parsed["entries"][number][] = [];
  const imports = new Map<string, Use>();
  const locals = new Map<string, ts.Statement>();
  const problems: string[] = [];
  for (const statement of ast.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const from = resolveImport(file.path, statement.moduleSpecifier.text, known);
      const bindings = statement.importClause?.namedBindings;
      if (from !== undefined && bindings !== undefined && ts.isNamedImports(bindings))
        for (const element of bindings.elements)
          imports.set(element.name.text, { name: (element.propertyName ?? element.name).text, from });
      continue;
    }
    const local = declaredName(statement);
    if (local === undefined) continue;
    if (exportedName(statement) === undefined) locals.set(local, statement);
    else imports.set(local, { name: local, from: file.path });
  }
  for (const statement of ast.statements) {
    const name = exportedName(statement);
    if (name === undefined) continue;
    for (const doc of ts.getJSDocCommentsAndTags(statement)) {
      if (!ts.isJSDoc(doc)) continue;
      const tags = doc.tags ?? [];
      const group = tags.find((tag) => tag.tagName.text === "catalogue");
      if (group === undefined) continue;
      const groupName = commentText(group.comment);
      const instead = commentText(tags.find((tag) => tag.tagName.text === "instead")?.comment);
      const summary = firstSentence(commentText(doc.comment));
      const where = `${file.path}: ${name}`;
      if (!GROUPS.some((known) => known.name === groupName))
        problems.push(`${where}: "${groupName}" is not a catalogue group (${GROUPS.map((g) => g.name).join(", ")})`);
      if (summary === "") problems.push(`${where}: describe what it is in its doc comment`);
      if (instead === "") problems.push(`${where}: say what it replaces with @instead`);
      entries.push({
        name,
        group: groupName,
        summary,
        instead,
        path: file.path,
        uses: usesOf(statement, imports, locals),
      });
    }
  }
  return { entries, problems };
}

/** Every catalogue entry, with what it is built from, and everything wrong with the catalogue. */
export function collectCatalogue(files: readonly SourceText[]): {
  readonly entries: readonly CatalogueEntry[];
  readonly problems: readonly string[];
} {
  const sources = files.filter((file) => isSource(file.path));
  const known = new Set(sources.map((file) => file.path));
  const parsed = sources
    .filter((file) => isRequired(file.path) || file.text.includes("@catalogue"))
    .map((file) => ({ file, ...parse(file, known) }));
  const byFile = new Map(parsed.map((item) => [item.file.path, new Set(item.entries.map((entry) => entry.name))]));
  const problems = parsed.flatMap((item) => [
    ...item.problems,
    ...(isRequired(item.file.path) && item.entries.length === 0
      ? [
          `${item.file.path}: no export is in the component catalogue; mark its main export with @catalogue and @instead`,
        ]
      : []),
  ]);
  const entries: CatalogueEntry[] = parsed.flatMap((item) =>
    item.entries.map(({ uses, ...entry }) => ({
      ...entry,
      builtFrom: [
        ...new Set(
          uses
            .filter((use) => use.name !== entry.name && byFile.get(use.from)?.has(use.name) === true)
            .map((use) => use.name),
        ),
      ].sort((left, right) => left.localeCompare(right, "en")),
    })),
  );
  const seen = new Set<string>();
  for (const entry of entries) {
    if (seen.has(entry.name)) problems.push(`${entry.path}: ${entry.name} is in the catalogue twice`);
    seen.add(entry.name);
  }
  return { entries, problems };
}

const cell = (text: string): string => text.replaceAll("|", "\\|");

function table(rows: readonly (readonly string[])[]): string {
  const widths = rows[0]?.map((_, column) => Math.max(3, ...rows.map((row) => (row[column] ?? "").length))) ?? [];
  const line = (row: readonly string[]): string =>
    `| ${row.map((value, column) => value.padEnd(widths[column] ?? 0)).join(" | ")} |`;
  const [head, ...body] = rows;
  return [line(head ?? []), `| ${widths.map((width) => "-".repeat(width)).join(" | ")} |`, ...body.map(line)].join(
    "\n",
  );
}

/** The catalogue's Markdown, linked from `docs/design/`: one section per group, entries in alphabetical order. */
export function renderCatalogue(entries: readonly CatalogueEntry[]): string {
  return GROUPS.map((group) => {
    const members = entries
      .filter((entry) => entry.group === group.name)
      .sort((left, right) => left.name.localeCompare(right.name, "en"));
    if (members.length === 0) return "";
    const rows = members.map((entry) => [
      `**${entry.name}**`,
      cell(entry.summary),
      cell(entry.instead),
      entry.builtFrom.length === 0 ? "-" : entry.builtFrom.join(", "),
      `[${entry.path.split("/").at(-1) ?? ""}](../../${entry.path})`,
    ]);
    return `### ${group.name}\n\n${group.about}\n\n${table([["Component", "What it is", "Use it instead of", "Built from", "File"], ...rows])}`;
  })
    .filter((section) => section !== "")
    .join("\n\n");
}

export const CATALOGUE_DOCUMENT = "docs/design/components.md";
const START = "<!-- component-catalogue:start -->";
const END = "<!-- component-catalogue:end -->";

/** The document with its generated part replaced, or null when its markers are missing. */
export function withCatalogue(document: string, entries: readonly CatalogueEntry[]): string | null {
  const first = document.indexOf(START);
  const last = document.indexOf(END);
  if (first < 0 || last < first) return null;
  return `${document.slice(0, first + START.length)}\n\n${renderCatalogue(entries)}\n\n${document.slice(last)}`;
}
