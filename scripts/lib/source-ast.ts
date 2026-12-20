// One place that turns TypeScript source into a syntax tree for the repository's own checks and generators.
// It wraps oxc-parser, the parser of the native toolchain (TypeScript 7 has no JavaScript compiler API), and gives
// the scripts the three things they need: positions as line numbers, the text of a node, and a walk that knows
// each node's ancestors. The tree is ESTree with TypeScript and JSX nodes; read the node names from there.

import { parseSync } from "oxc-parser";
import type { Comment, Function, Node, Program } from "oxc-parser";

export type { Comment, Node };
export type NodeOf<Type extends Node["type"]> = Extract<Node, { readonly type: Type }>;

export interface ParsedSource {
  readonly program: Program;
  readonly comments: readonly Comment[];
  readonly text: string;
  /** The 1-based line of a character offset. */
  readonly lineAt: (offset: number) => number;
  /** The source text of a node, as written. */
  readonly textOf: (node: { readonly start: number; readonly end: number }) => string;
}

/** Parse a file. The parser recovers from errors, so a file with a syntax error still yields a tree: type checking reports it. */
export function parseSource(path: string, text: string): ParsedSource {
  const { program, comments } = parseSync(path, text, { lang: path.endsWith(".ts") ? "ts" : "tsx", astType: "ts" });
  const lineStarts = [0];
  for (let index = text.indexOf("\n"); index >= 0; index = text.indexOf("\n", index + 1)) lineStarts.push(index + 1);
  return {
    program,
    comments,
    text,
    lineAt: (offset) => {
      let low = 0;
      let high = lineStarts.length - 1;
      while (low < high) {
        const middle = Math.ceil((low + high) / 2);
        if ((lineStarts[middle] ?? 0) <= offset) low = middle;
        else high = middle - 1;
      }
      return low + 1;
    },
    textOf: (node) => text.slice(node.start, node.end),
  };
}

/** Whether a value is a syntax node of the given type (or, with no type, of any type). */
export function is<Type extends Node["type"]>(node: unknown, type: Type): node is NodeOf<Type>;
export function is(node: unknown): node is Node;
export function is(node: unknown, type?: string): boolean {
  return (
    typeof node === "object" &&
    node !== null &&
    "type" in node &&
    typeof node.type === "string" &&
    (type === undefined || node.type === type)
  );
}

/** The direct child nodes of a node, in source order. */
export function childrenOf(node: Node): Node[] {
  const children: Node[] = [];
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) for (const item of value as unknown[]) if (is(item)) children.push(item);
    if (is(value)) children.push(value);
  }
  return children.sort((left, right) => left.start - right.start);
}

/** Visit a node and everything below it, parents before children. `ancestors` runs from the root to the parent. */
export function walk(root: Node, visit: (node: Node, ancestors: readonly Node[]) => void): void {
  const ancestors: Node[] = [];
  const step = (node: Node): void => {
    visit(node, ancestors);
    ancestors.push(node);
    for (const child of childrenOf(node)) step(child);
    ancestors.pop();
  };
  step(root);
}

/** The text of a string literal or of a template with no substitutions, otherwise undefined. */
export function stringValue(node: unknown): string | undefined {
  if (is(node, "Literal") && typeof node.value === "string") return node.value;
  if (is(node, "TemplateLiteral") && node.expressions.length === 0) return node.quasis[0]?.value.cooked ?? undefined;
  return undefined;
}

/** The name of an identifier, in code or in markup, otherwise undefined. */
export function identifierName(node: unknown): string | undefined {
  if (is(node, "Identifier") || is(node, "JSXIdentifier")) return node.name;
  return undefined;
}

const FUNCTIONS = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "TSDeclareFunction",
  "TSEmptyBodyFunctionExpression",
]);

/** Whether a node is a function declaration or expression (not an arrow function), with or without a body. */
export function isFunction(node: unknown): node is Function {
  return is(node) && FUNCTIONS.has(node.type);
}
