// How the shared-component contract (shared-policy.ts) recognizes each pattern written by hand: pure questions about one
// piece of the syntax tree. Which pattern is refused, where, and what to use instead is decided there.

import { is, isFunction, stringValue, walk } from "../../lib/source-ast.ts";
import type { Node, NodeOf, ParsedSource } from "../../lib/source-ast.ts";

const FILE_READS = new Set(["text", "arrayBuffer", "bytes", "stream"]);

type Opening = NodeOf<"JSXOpeningElement">;
type Element = NodeOf<"JSXElement">;

/** An attribute's value when it is written as a string, in quotes or in braces. */
export function attributeText(element: Opening, name: string, source: ParsedSource): string | undefined {
  for (const attribute of element.attributes) {
    if (!is(attribute, "JSXAttribute") || source.textOf(attribute.name) !== name) continue;
    const value = attribute.value;
    if (is(value, "Literal") && typeof value.value === "string") return value.value;
    if (is(value, "JSXExpressionContainer") && !is(value.expression, "JSXEmptyExpression"))
      return typeof (value.expression as Partial<NodeOf<"Literal">>).value === "string" &&
        is(value.expression, "Literal")
        ? (value.expression.value as string)
        : undefined;
  }
  return undefined;
}

/** A self-closing element: `<Icon />`, as opposed to one with children and a closing tag. */
const isSelfClosing = (node: Node): node is Element => is(node, "JSXElement") && node.closingElement === null;

/** Whether an element is a button: the shared one, its icon form, or the bare element it is made of. */
export function isButton(tag: string): boolean {
  return tag === "button" || tag === "Button" || tag === "IconButton";
}

/** What an element holds, without the blank text that only lays out the source. */
function written(element: Element): Node[] {
  return element.children.filter((child) => !(is(child, "JSXText") && (child.raw ?? child.value).trim() === ""));
}

/** Whether a shared button is given its look by class (`primary`, `quiet-action`) in place of its `level`. */
export function namesLevel(element: Opening, source: ParsedSource): boolean {
  const tag = source.textOf(element.name);
  if (tag !== "Button" && tag !== "PendingButton") return false;
  const classes = (attributeText(element, "class", source) ?? "").split(/\s+/u);
  return classes.includes("primary") || classes.includes("quiet-action");
}

/** Whether a Button holds an icon and nothing else, so its name is missing or written apart from IconButton's label. */
export function holdsOnlyIcon(element: Element, source: ParsedSource): boolean {
  const children = written(element);
  return (
    source.textOf(element.openingElement.name) === "Button" &&
    children.length > 0 &&
    children.every((child) => isSelfClosing(child) && source.textOf(child.openingElement.name) === "Icon")
  );
}

/**
 * Whether a button is a row that opens something: it holds parts of its own (a `<span>`) and a chevron of its own. A
 * step button ("Next" and its arrow) holds no part, so it is not one.
 */
export function isOpeningRow(element: Element, source: ParsedSource): boolean {
  if (!isButton(source.textOf(element.openingElement.name))) return false;
  const children = written(element);
  const chevron = children.some(
    (child) =>
      isSelfClosing(child) &&
      source.textOf(child.openingElement.name) === "Icon" &&
      attributeText(child.openingElement, "name", source) === "chevron",
  );
  const parts = children.some(
    (child) =>
      is(child, "JSXElement") && child.closingElement !== null && source.textOf(child.openingElement.name) === "span",
  );
  return chevron && parts;
}

/** Whether a call reads a chosen file by hand: `file.text()`, `upload.arrayBuffer()` and the like, on a name ending in "file". */
export function readsFile(node: NodeOf<"CallExpression">): boolean {
  const callee = node.callee;
  return (
    is(callee, "MemberExpression") &&
    !callee.computed &&
    is(callee.property, "Identifier") &&
    FILE_READS.has(callee.property.name) &&
    is(callee.object, "Identifier") &&
    /file$/iu.test(callee.object.name)
  );
}

/** Whether a list sits inside a Notice: the element is a `<ul>` or `<ol>` with a `<Notice>` among its ancestors. */
export function insideNotice(ancestors: readonly Node[], source: ParsedSource): boolean {
  return ancestors.some((parent) => is(parent, "JSXElement") && source.textOf(parent.openingElement.name) === "Notice");
}

/** The expression inside any parentheses. */
function unwrap(node: Node): Node {
  return is(node, "ParenthesizedExpression") ? node.expression : node;
}

/** Whether a dash is written as a value in markup: `{x ? "-" : y}`, or `-` alone as an element's text. */
export function writesDash(node: Node, ancestors: readonly Node[]): boolean {
  if (is(node, "JSXText")) return (node.raw ?? node.value).trim() === "-";
  if (!is(node, "Literal") || node.value !== "-") return false;
  let index = ancestors.length - 1;
  while (
    index >= 0 &&
    (is(ancestors[index], "ParenthesizedExpression") || is(ancestors[index], "ConditionalExpression"))
  )
    index -= 1;
  return is(ancestors[index], "JSXExpressionContainer");
}

/** Whether an expression turns on `hidden`, the privacy choice: `hidden || busy`, `busy || hidden`. */
function mentionsHidden(node: Node): boolean {
  const inner = unwrap(node);
  if (is(inner, "Identifier")) return inner.name === "hidden";
  return (
    is(inner, "LogicalExpression") &&
    inner.operator === "||" &&
    (mentionsHidden(inner.left) || mentionsHidden(inner.right))
  );
}

/** Whether a button is turned off while amounts are hidden, outside the RevealGate that offers to show them. */
export function hiddenDisabledButton(element: Opening, ancestors: readonly Node[], source: ParsedSource): boolean {
  const tag = source.textOf(element.name);
  if (!isButton(tag) && tag !== "PendingButton") return false;
  const disabled = element.attributes.find(
    (attribute) => is(attribute, "JSXAttribute") && source.textOf(attribute.name) === "disabled",
  );
  const value = is(disabled, "JSXAttribute") ? disabled.value : null;
  if (!is(value, "JSXExpressionContainer") || is(value.expression, "JSXEmptyExpression")) return false;
  if (!mentionsHidden(value.expression)) return false;
  return !ancestors.some(
    (parent) => is(parent, "JSXElement") && source.textOf(parent.openingElement.name) === "RevealGate",
  );
}

/** Whether a class attribute names the value card itself (`value-card`), not one of its parts (`value-card-title`). */
export function namesValueCard(element: Opening, source: ParsedSource): boolean {
  return (attributeText(element, "class", source) ?? "").split(/\s+/u).includes("value-card");
}

/** Whether a field element takes Field's attributes: it spreads `control`, as Field's render function hands it. */
export function spreadsControl(element: Opening): boolean {
  return element.attributes.some(
    (attribute) =>
      is(attribute, "JSXSpreadAttribute") &&
      is(attribute.argument, "Identifier") &&
      attribute.argument.name === "control",
  );
}

/** Whether the file declares its own function or value named `name`, so a call to it is not the browser's. */
export function declares(source: ParsedSource, name: string): boolean {
  let found = false;
  const named = (pattern: Node | null): boolean => {
    if (is(pattern, "AssignmentPattern")) return named(pattern.left);
    if (is(pattern, "RestElement")) return named(pattern.argument);
    return is(pattern, "Identifier") && pattern.name === name;
  };
  walk(source.program, (node) => {
    if (found) return;
    if (isFunction(node))
      found = (node.type !== "FunctionExpression" && named(node.id)) || node.params.some((param) => named(param));
    else if (is(node, "VariableDeclarator")) found = named(node.id);
    else if (is(node, "ArrowFunctionExpression")) found = node.params.some((param) => named(param));
  });
  return found;
}

export const isText = (node: Node): boolean => stringValue(node) !== undefined || is(node, "TemplateLiteral");

const isNumber = (node: Node, value: string): boolean =>
  is(node, "Literal") && typeof node.value === "number" && node.raw === value;

/** The side of a comparison that is not the number `value`, when the condition compares with it. */
export function comparedWith(condition: Node, value: string): Node | undefined {
  const node = unwrap(condition);
  if (!is(node, "BinaryExpression") || !EQUALITY.includes(node.operator)) return undefined;
  if (isNumber(node.right, value)) return node.left;
  if (isNumber(node.left, value)) return node.right;
  return undefined;
}

/** Whether a branch writes the count itself in front: "1 minute ago", or `${String(count)} minutes ago`. */
export function writesCount(branch: Node, count: string, source: ParsedSource): boolean {
  const plain = stringValue(branch);
  if (plain !== undefined) return /^1\s/u.test(plain);
  if (!is(branch, "TemplateLiteral") || branch.expressions.length === 0 || branch.quasis[0]?.value.cooked !== "")
    return false;
  const first = source.textOf(branch.expressions[0] as Node).replace(/\s/gu, "");
  return first === count || first === `String(${count})`;
}

/** Whether a condition compares something with the number `value`, on either side. */
export function comparesWith(condition: Node, value: string, operators: readonly string[]): boolean {
  const node = unwrap(condition);
  if (!is(node, "BinaryExpression")) return false;
  if (!operators.includes(node.operator)) return false;
  return [node.left, node.right].some((side) => isNumber(side, value));
}

export const EQUALITY = ["===", "!=="];
export const ORDER = [">", "<", ">=", "<="];

/** Whether a branch, or a branch of a conditional inside it, is the word "gain" or "loss". */
export function namesTone(node: Node): boolean {
  const inner = unwrap(node);
  if (is(inner, "Literal") && typeof inner.value === "string") return inner.value === "gain" || inner.value === "loss";
  return is(inner, "ConditionalExpression") && (namesTone(inner.consequent) || namesTone(inner.alternate));
}

/** Whether a function given to a timer moves focus: it calls `.focus(` somewhere in its body. */
export function focuses(node: Node): boolean {
  let found = false;
  walk(node, (child) => {
    if (
      is(child, "CallExpression") &&
      is(child.callee, "MemberExpression") &&
      !child.callee.computed &&
      is(child.callee.property, "Identifier") &&
      child.callee.property.name === "focus"
    )
      found = true;
  });
  return found;
}

/** The name a call is made by: `f(...)`, `window.f(...)` or `x?.f(...)`, otherwise nothing. */
export function calledName(callee: Node): string | undefined {
  if (is(callee, "Identifier")) return callee.name;
  if (
    is(callee, "MemberExpression") &&
    !callee.computed &&
    is(callee.object, "Identifier") &&
    is(callee.property, "Identifier")
  )
    return ["window", "globalThis", "self"].includes(callee.object.name) ? callee.property.name : undefined;
  return undefined;
}
