// The rendered audits press the app's buttons by name. This finds the names no source of the app can show any more, so a
// changed word fails in a second here and not after minutes in a browser.
import { childrenOf, is, type Node, parseSource } from "../../lib/source-ast.ts";

export interface SourceFile {
  readonly path: string;
  readonly text: string;
}
interface NamedButton {
  readonly line: number;
  readonly name: string;
}

const tidy = (text: string): string => text.replace(/\s+/g, " ").trim();
/** Stands for the part of a sentence the app fills in, such as a count or a name. */
const GAP = "\u0000";

function everyNode(node: Node, visit: (node: Node) => void): void {
  visit(node);
  for (const child of childrenOf(node)) everyNode(child, visit);
}

/** The pressing helpers of the audits, whose only argument is a button's name. */
const PRESSES = new Set(["click", "press"]);

/** Every button an audit names: `click("Save")`, `getByRole("button", { name: "Save" })` and a comparison in a page script. */
export function namedButtons({ path, text }: SourceFile): NamedButton[] {
  const source = parseSource(path, text);
  const found: NamedButton[] = [];
  everyNode(source.program, (node) => {
    if (is(node, "CallExpression")) {
      const [first, second] = node.arguments;
      const called = is(node.callee, "MemberExpression")
        ? source.textOf(node.callee.property)
        : source.textOf(node.callee);
      if (PRESSES.has(called) && is(node.callee, "Identifier")) {
        if (is(first, "Literal") && typeof first.value === "string")
          found.push({ line: source.lineAt(first.start), name: tidy(first.value) });
        if (is(first, "TemplateLiteral"))
          found.push({
            line: source.lineAt(first.start),
            name: tidy(first.quasis.map((part) => part.value.cooked ?? "").join(GAP)),
          });
      }
      const named = called === "getByRole" && second !== undefined ? source.textOf(second) : "";
      const name = /\bname: "([^"]+)"/u.exec(named)?.[1];
      if (name !== undefined && is(first, "Literal") && first.value === "button")
        found.push({ line: source.lineAt(node.start), name: tidy(name) });
    }
    // A script for the page is text here, so a comparison with a button's words is read out of it.
    const script = is(node, "Literal") ? node.value : is(node, "TemplateElement") ? node.value.cooked : null;
    if (typeof script === "string" && script.includes("button"))
      for (const match of script.matchAll(/textContent\.trim\(\) ?={2,3} ?(['"])([^'"]+)\1/gu))
        found.push({ line: source.lineAt(node.start), name: tidy(match[2] ?? "") });
  });
  return found;
}

/** Everything the app's sources can show: whole texts, and texts with gaps the app fills in. */
export function shownWords(files: readonly SourceFile[]): ReadonlySet<string> {
  const words = new Set<string>();
  for (const { path, text } of files)
    everyNode(parseSource(path, text).program, (node) => {
      if (is(node, "Literal") && typeof node.value === "string") words.add(tidy(node.value));
      if (is(node, "TemplateLiteral")) words.add(tidy(node.quasis.map((part) => part.value.cooked ?? "").join(GAP)));
      if (is(node, "JSXElement") || is(node, "JSXFragment"))
        words.add(tidy(node.children.map((child) => (is(child, "JSXText") ? child.value : GAP)).join("")));
      if (is(node, "JSXText")) words.add(tidy(node.value));
    });
  words.delete("");
  return words;
}

/** A text with gaps matches only when this many of its own letters are fixed, or any name would do. */
const FIXED_LETTERS = 4;

/** The names that none of the words can produce. */
export function unknownNames(names: readonly string[], words: ReadonlySet<string>): string[] {
  const patterns = [...words]
    .filter((word) => word.includes(GAP) && word.replace(/[^\p{L}]/gu, "").length >= FIXED_LETTERS)
    .map(
      (word) =>
        new RegExp(
          `^${word
            .split(GAP)
            .map((part) => part.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&"))
            .join(".*")}$`,
          "u",
        ),
    );
  return names.filter((name) => {
    const example = name.replaceAll(GAP, "2");
    return !words.has(name) && !patterns.some((pattern) => pattern.test(example));
  });
}
