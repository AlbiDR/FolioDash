import { is, parseSource, stringValue, walk as walkTree } from "../../lib/source-ast.ts";
import type { Node } from "../../lib/source-ast.ts";

// The root is the first thing a visitor sees, so this list stays minimal: a new entry needs a documented reason
// that no tool-supported explicit path in config/ can meet (CleanStack section 4.3). tsconfig.json is the solution
// file that lets the type-aware linter and editors find the four projects in config/; the linter has no flag for it.
const ROOT_FILES = new Set([
  "README.md",
  "AGENTS.md",
  ".gitignore",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
]);
const ROOT_DIRECTORIES = new Set([".github", "config", "design", "docs", "scripts", "src", "tests"]);
const GENERATED_OR_PRIVATE =
  /(?:^|\/)(?:node_modules|dist|build|coverage|private|local-data|backups|imports|\.Monthly Exports|\.cache|test-results|playwright-report)(?:\/|$)|(?:^|\/)\.env(?:\.|$)|\.(?:xlsx?|xlsm|csv|pdf|sqlite3?|db|log|zip|pem|key)$|(?:^|\/)(?:\.DS_Store|\.clasp(?:rc)?\.json)$/i;

/** Tracked paths only: this cannot certify the contents of a file or ignored local data. */
export function pathProblems(files: readonly string[]): string[] {
  const casing = new Map<string, string>();
  return files.flatMap((file) => {
    const root = file.split("/")[0] ?? "";
    const problems: string[] = [];
    if (file.includes("/") ? !ROOT_DIRECTORIES.has(root) : !ROOT_FILES.has(file))
      problems.push(`${file}: unapproved root entry`);
    if (GENERATED_OR_PRIVATE.test(file)) problems.push(`${file}: generated or private artifact`);
    const parts = file.split("/");
    for (let count = 1; count <= parts.length; count++) {
      const prefix = parts.slice(0, count).join("/");
      const folded = prefix.toLowerCase();
      const existing = casing.get(folded);
      if (existing !== undefined && existing !== prefix) problems.push(`${file}: case-colliding path with ${existing}`);
      casing.set(folded, prefix);
    }
    // The one binary exception: synthetic design mockups, PNG only, beside the design documents that cite them.
    if (
      file.startsWith("docs/") &&
      !/^docs\/(?:README\.md|(?:architecture|design|operations)\/.+\.md|design\/images\/[a-z0-9]+(?:-[a-z0-9]+)*\.png)$/.test(
        file,
      )
    )
      problems.push(`${file}: documentation belongs in a named documentation section`);
    if (file.startsWith("config/") && !/\.(?:json|ts)$/.test(file))
      problems.push(`${file}: configuration directory contains non-configuration content`);
    if (file.startsWith("scripts/") && !file.endsWith(".ts"))
      problems.push(`${file}: tooling directory contains non-tooling content`);
    // The design project runs on Node and Python as it is, without the app's compiler; what it builds stays in the
    // git-ignored design/build (CleanStack section 4.3, REP-8).
    if (file.startsWith("design/") && !/\.(?:mjs|py|json|md)$/.test(file))
      problems.push(`${file}: the design folder holds only its source, figures and guides`);
    if (/\.test\.tsx?$/.test(file) && !/^(?:src|tests|scripts)\//.test(file))
      problems.push(`${file}: a test file must live in src, tests or scripts, where a test runner looks`);
    if (file.startsWith("tests/") && !file.endsWith(".ts"))
      problems.push(`${file}: tests must be TypeScript; binary fixtures need a reviewed policy exception`);
    if (file.startsWith("src/adapters/") && file.split("/").length < 4)
      problems.push(`${file}: adapters belong in a named integration directory`);
    if (file.startsWith("src/") && file.endsWith(".md")) problems.push(`${file}: documentation belongs in docs`);
    return problems;
  });
}

export function layer(file: string): string | null {
  if (file.startsWith("src/core/")) return "core";
  if (file.startsWith("src/applications/")) return "applications";
  if (file.startsWith("src/adapters/")) return "adapters";
  for (const name of ["app", "shared", "presentation", "service-worker"]) {
    if (file.startsWith(`src/interfaces/web/${name}/`)) return name;
  }
  if (file.startsWith("src/interfaces/web/features/")) return `feature:${file.split("/")[4] ?? ""}`;
  return null;
}

/** Both value imports and type-only imports obey the same dependency direction. */
export function allowedDependency(from: string, to: string): boolean {
  const source = layer(from);
  const target = layer(to);
  if (source === null || target === null) return false;
  if (source === target) return true;
  if (source === "core" || source === "shared" || source === "service-worker") return false;
  if (source === "applications") return target === "core";
  if (source === "adapters") return target === "applications" || target === "core";
  if (source === "presentation") return ["core", "applications", "shared"].includes(target);
  if (source.startsWith("feature:")) return ["core", "applications", "shared", "presentation"].includes(target);
  return source === "app";
}

export interface SourceFile {
  readonly file: string;
  readonly text: string;
}

/** Inspect syntax, including re-exports, dynamic imports and import type expressions. */
export function architectureProblems(sources: readonly SourceFile[]): string[] {
  const problems: string[] = [];
  const known = new Set(sources.map(({ file }) => file));
  const graph = new Map<string, string[]>();
  for (const { file, text } of sources) {
    if (!/\.tsx?$/.test(file) || !file.startsWith("src/") || /\.test\.tsx?$/.test(file) || file.endsWith(".d.ts"))
      continue;
    const owner = layer(file);
    if (owner === null) {
      problems.push(`${file}: source has no architecture owner`);
      continue;
    }
    const source = parseSource(file, text);
    const edges: string[] = [];
    graph.set(file, edges);
    const check = (node: Node, specifier: Node | null | undefined): void => {
      const line = source.lineAt(node.start);
      const fail = (message: string): void => {
        problems.push(`${file}:${String(line)}: ${message}`);
      };
      const spec = stringValue(specifier);
      if (spec === undefined) {
        fail("nonliteral module dependency cannot be checked");
        return;
      }
      if (!spec.startsWith(".")) {
        const externalAllowed = ["app", "shared", "presentation"].includes(owner) || owner.startsWith("feature:");
        if (!externalAllowed || !/^(?:preact(?:\/|$)|d3-(?:array|scale|shape)$)/.test(spec))
          fail(`forbidden external dependency ${spec}`);
        return;
      }
      const parts = file.split("/").slice(0, -1);
      for (const part of spec.split("/")) {
        if (part === "..") parts.pop();
        else if (part !== "." && part !== "") parts.push(part);
      }
      const base = parts.join("/");
      if (base.endsWith(".css") && file.startsWith("src/interfaces/web/") && known.has(base)) return;
      const target = [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((candidate) =>
        known.has(candidate),
      );
      if (target === undefined) {
        fail(`unresolved dependency ${spec}`);
        return;
      }
      if (!allowedDependency(file, target) || /\.test\.tsx?$/.test(target) || target.endsWith(".d.ts"))
        fail(`forbidden dependency ${target}`);
      edges.push(target);
    };
    walkTree(source.program, (node) => {
      if (
        is(node, "ImportDeclaration") ||
        ((is(node, "ExportNamedDeclaration") || is(node, "ExportAllDeclaration")) && node.source !== null)
      )
        check(node, node.source);
      if (is(node, "TSImportEqualsDeclaration"))
        check(
          node,
          is(node.moduleReference, "TSExternalModuleReference") ? node.moduleReference.expression : undefined,
        );
      if (is(node, "TSImportType")) check(node, node.source);
      if (is(node, "ImportExpression")) check(node, node.source);
      if (is(node, "CallExpression") && is(node.callee, "Identifier") && node.callee.name === "require")
        check(node, node.arguments[0]);
    });
  }
  const visited = new Set<string>();
  const active = new Set<string>();
  const walk = (file: string, chain: readonly string[]): void => {
    if (active.has(file)) {
      problems.push(`dependency cycle: ${[...chain, file].join(" -> ")}`);
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    active.add(file);
    for (const target of graph.get(file) ?? []) walk(target, [...chain, file]);
    active.delete(file);
  };
  for (const file of graph.keys()) walk(file, []);
  return problems;
}
