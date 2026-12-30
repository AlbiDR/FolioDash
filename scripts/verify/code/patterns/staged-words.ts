// What the shared-component contract (../shared-policy.ts) knows about Length Stages: the one way they are written, as a list
// (`StagedWords`), and that no stage holds money. Every value that is certain to be a stage is read, through the
// constants and functions of the same file it is made with. Words handed over from another file are read where they are made.

import { identifierName, is, isFunction, stringValue, walk } from "../../../lib/source-ast.ts";
import type { Node, ParsedSource } from "../../../lib/source-ast.ts";

/** What writes an amount or a percentage as text. */
const MONEY_TEXT = new Set([
  "formatEuro",
  "formatSignedEuro",
  "formatPercent",
  "euroLabel",
  "euroAxisLabel",
  "typedAmount",
]);
const MONEY_SIGN = /€|\d\s?%/u;
/** The names of the whole words that a `short` form would stand beside. */
const WHOLE = new Set(["label", "name", "title", "long", "full"]);
/** The attributes and fields that take words in one length or in several. */
const TAKES_STAGES = new Set(["label", "labelBeside", "title", "detail", "details", "kind"]);

const namesStages = (node: Node | null | undefined, source: ParsedSource): boolean =>
  node !== null && node !== undefined && /\bStagedWords\b/u.test(source.textOf(node));

/** The part of a node that is a stage or a list of them, when the node says so. */
function stagesIn(node: Node, ancestors: readonly Node[], source: ParsedSource): Node | null {
  if (is(node, "JSXAttribute")) {
    const name = source.textOf(node.name);
    const element = ancestors.at(-1);
    const value = is(node.value, "JSXExpressionContainer") ? node.value.expression : null;
    if (is(element, "JSXOpeningElement") && source.textOf(element.name) === "LengthStages")
      return name === "words" || name === "beside" ? (value ?? node.value) : null;
    return TAKES_STAGES.has(name) && is(value, "ArrayExpression") ? value : null;
  }
  if (is(node, "Property"))
    return TAKES_STAGES.has(identifierName(node.key) ?? "") && is(node.value, "ArrayExpression") ? node.value : null;
  if (is(node, "TSSatisfiesExpression")) return namesStages(node.typeAnnotation, source) ? node.expression : null;
  if (is(node, "VariableDeclarator")) {
    const named = is(node.id, "Identifier") ? node.id : null;
    const typed = named !== null && namesStages(named.typeAnnotation, source);
    return typed || /Stages$/u.test(named?.name ?? "") ? node.init : null;
  }
  if (isFunction(node) || is(node, "ArrowFunctionExpression")) {
    const named = !is(node, "ArrowFunctionExpression") && /Stages$/u.test(node.id?.name ?? "");
    return named || namesStages(node.returnType, source) ? node.body : null;
  }
  return null;
}

/** The constants and functions of a file, by name, each with what it is made of. */
function declarations(source: ParsedSource): Map<string, Node[]> {
  const made = new Map<string, Node[]>();
  const add = (name: string, node: Node): void => void made.set(name, [...(made.get(name) ?? []), node]);
  walk(source.program, (node) => {
    if (isFunction(node) && node.id !== null && node.body !== null) add(node.id.name, node.body);
    if (!is(node, "VariableDeclarator") || node.init === null) return;
    const { id, init } = node;
    if (is(id, "Identifier")) add(id.name, init);
    // `const [long, brief] = dateStages(date)`
    if (is(id, "ArrayPattern")) for (const part of id.elements) if (is(part, "Identifier")) add(part.name, init);
  });
  return made;
}

/** Whether an identifier is a value in use, and not the name of a field: `row.amount`, `{ amount: 1 }`. */
function isRead(node: Node, parent: Node | undefined): boolean {
  if (is(parent, "MemberExpression")) return parent.object === node || parent.computed;
  return !is(parent, "Property") || parent.value === node || parent.computed;
}

function writesMoney(node: Node, parent: Node | undefined): boolean {
  if (is(node, "Identifier")) return MONEY_TEXT.has(node.name);
  if (is(node, "TemplateLiteral"))
    return node.quasis.some(
      ({ value }, index) => MONEY_SIGN.test(value.cooked ?? "") || (index > 0 && /^\s?%/u.test(value.cooked ?? "")),
    );
  return !is(parent, "JSXAttribute") && MONEY_SIGN.test(stringValue(node) ?? "");
}

/** Every place in a file where an amount or a percentage is written into a stage. */
export function moneyInStages(source: ParsedSource): Node[] {
  const made = declarations(source);
  const found = new Set<Node>();
  const seen = new Set<Node>();
  const read = (root: Node): void => {
    if (seen.has(root)) return;
    seen.add(root);
    walk(root, (node, ancestors) => {
      const parent = ancestors.at(-1);
      if (writesMoney(node, parent)) found.add(node);
      else if (is(node, "Identifier") && isRead(node, parent))
        for (const maker of made.get(node.name) ?? []) read(maker);
    });
  };
  walk(source.program, (node, ancestors) => {
    const stages = stagesIn(node, ancestors, source);
    if (stages !== null) read(stages);
  });
  return [...found];
}

const isWords = (node: Node | null | undefined, source: ParsedSource): boolean =>
  is(node, "TSTypeAnnotation") && /^:\s*string\b/u.test(source.textOf(node));

/** Whether an object or a type stores the shorter words in a field of their own: `{ label: "1 week", short: "1W" }`. */
export function pairsLengths(node: Node, source: ParsedSource): boolean {
  const fields: readonly Node[] = is(node, "ObjectExpression")
    ? node.properties
    : is(node, "TSTypeLiteral")
      ? node.members
      : is(node, "TSInterfaceBody")
        ? node.body
        : [];
  const names = new Set<string>();
  for (const field of fields) {
    if (is(field, "Property") && !is(field.value, "Literal")) names.add(identifierName(field.key) ?? "");
    else if (is(field, "Property") && stringValue(field.value) !== undefined)
      names.add(identifierName(field.key) ?? "");
    else if (is(field, "TSPropertySignature") && isWords(field.typeAnnotation, source))
      names.add(identifierName(field.key) ?? "");
  }
  return names.has("short") && [...names].some((name) => WHOLE.has(name));
}
