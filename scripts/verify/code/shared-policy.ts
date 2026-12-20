// The shared-component contract as pure functions (docs/design/components.md, Guardrails). Once a shared component
// exists, the thing it replaces may not be written by hand again: each rule names a pattern, the files where it may
// appear (the component itself), and the component to use instead. A real exception is written beside the code as
// `// shared-allow <rule>: <reason>` (or `{/* ... */}` in markup) on the lines just above it; an exception with no
// reason, an unknown rule or nothing left to excuse is itself a problem, so none can outlive the code it excused.

import { is, isFunction, parseSource, stringValue, walk } from "../../lib/source-ast.ts";
import type { Node, NodeOf, ParsedSource } from "../../lib/source-ast.ts";

export interface SharedFile {
  readonly path: string;
  readonly text: string;
}

const WEB = "src/interfaces/web/";

interface Rule {
  /** What the person writing code is told to use instead, with its file. */
  readonly use: string;
  /** The files, from the web interface folder, that may write the pattern: the component itself. */
  readonly allowed: readonly string[];
}

/** Every rule the check knows, by name. Rules are added as the copies of a component are moved onto it. */
export const RULES: Readonly<Record<string, Rule>> = {
  "field-control": {
    use: "Draw the control through Field (shared/controls/field.tsx), spreading its `control`, or use AmountField, DateField, SelectField, CheckField, RadioChoices or FilePicker.",
    allowed: [
      "shared/controls/check-field.tsx",
      "shared/controls/radio-choices.tsx",
      "shared/controls/file-picker.tsx",
      // The charts' own date slider: a shared control, read by pointing as well as by keys.
      "presentation/charts/chart-date-control.tsx",
    ],
  },
  "date-input": {
    use: "Use DateField (presentation/date-field.tsx).",
    allowed: ["presentation/date-field.tsx"],
  },
  "checkbox-input": {
    use: "Use CheckField (shared/controls/check-field.tsx), or ConsentAction when the tick unlocks an action.",
    allowed: ["shared/controls/check-field.tsx"],
  },
  "radio-input": {
    use: "Use RadioChoices (shared/controls/radio-choices.tsx).",
    allowed: ["shared/controls/radio-choices.tsx"],
  },
  "file-input": {
    use: "Use FilePicker (shared/controls/file-picker.tsx).",
    allowed: ["shared/controls/file-picker.tsx"],
  },
  "browser-confirm": {
    use: "Use ConfirmAction (shared/controls/confirm-action.tsx), or ConsentAction for a lasting change.",
    allowed: [],
  },
  "before-unload": {
    use: "Use useLeaveGuard (shared/hooks/use-leave-guard.ts).",
    allowed: ["shared/hooks/use-leave-guard.ts"],
  },
  "plural-by-hand": {
    use: 'Use countOf (presentation/count-text.ts): countOf(n, "fund"), or countOf(n, "fund keeps", "funds keep").',
    allowed: ["presentation/count-text.ts"],
  },
  "tone-by-hand": {
    use: "Use toneOf or toneClass (presentation/tone.ts), so zero and a missing figure take no colour.",
    allowed: ["presentation/tone.ts"],
  },
  "focus-after-frame": {
    use: "Use useFocusAfterRender (shared/hooks/use-focus-after-render.ts), which focuses once the render has shown it.",
    allowed: ["shared/hooks/use-focus-after-render.ts"],
  },
  "reduced-motion-by-hand": {
    use: "Use prefersReducedMotion, onReducedMotionChange or useReducedMotion (shared/motion/reduced-motion.ts).",
    allowed: ["shared/motion/reduced-motion.ts"],
  },
  "live-region-by-hand": {
    use: "Use LiveStatus (shared/controls/live-status.tsx), or a Notice with its role, so the words are spoken through the regions kept on the page.",
    allowed: [],
  },
  "open-row-by-hand": {
    use: "Use OpenRow (shared/controls/open-row.tsx): a row that opens something in place, with its chevron and its feedback.",
    allowed: [],
  },
  "details-by-hand": {
    use: 'Use CardDisclosure for a card\'s last row, Disclosure for a secondary "more", or InlineDisclosure inside content (shared/controls/disclosure.tsx).',
    allowed: ["shared/controls/card-disclosure.tsx", "shared/controls/disclosure.tsx"],
  },
  "file-read-by-hand": {
    use: "Use readTextFile, which refuses an oversized file before reading it, or fileBytesLater (shared/controls/file-picker.tsx).",
    allowed: ["shared/controls/file-picker.tsx"],
  },
  "issue-list-by-hand": {
    use: "Use IssueList (shared/controls/issue-list.tsx) for a list inside a Notice, so its cells are written and spoken one way.",
    allowed: [],
  },
  "isin-field-by-hand": {
    use: "Use FundDraftFields (features/import/manual/fund-draft-fields.tsx), so the ISIN box is never corrected by the keyboard.",
    allowed: ["features/import/manual/fund-draft-fields.tsx"],
  },
  "value-card-by-hand": {
    use: "Use ValueCard (features/overview/cards/value-ledger.tsx), so every value card has the same title line, value and ledger.",
    allowed: ["features/overview/cards/value-ledger.tsx"],
  },
  "missing-value-by-hand": {
    use: "Pass null to Amount or Percent, or use MissingValue (presentation/missing-value.tsx), so a missing value is named for a screen reader and never read as a minus sign.",
    allowed: ["presentation/missing-value.tsx"],
  },
  "reveal-gate-by-hand": {
    use: "Wrap the action in RevealGate (presentation/privacy/reveal-gate.tsx), so while amounts are hidden a button that shows them stands in its place.",
    allowed: [],
  },
  "today-by-hand": {
    use: "Use todayOnDevice (presentation/date-field.tsx) for today's date, or Date.now() for a moment in time.",
    allowed: ["presentation/date-field.tsx"],
  },
};

const FIELD_TAGS = new Set(["input", "select", "textarea"]);
const TYPE_RULES: Readonly<Record<string, string>> = {
  date: "date-input",
  checkbox: "checkbox-input",
  radio: "radio-input",
  file: "file-input",
};
const TIMERS = new Set(["requestAnimationFrame", "setTimeout", "queueMicrotask"]);
const FILE_READS = new Set(["text", "arrayBuffer", "bytes", "stream"]);
const WAIVER = /shared-allow\s+([a-z-]+)\s*:([^*\n]*)/g;

/** Whether a file is held to the contract: production source of the web interface. */
export function isChecked(path: string): boolean {
  return path.startsWith(WEB) && /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.includes("/browser/");
}

interface Finding {
  readonly rule: string;
  readonly line: number;
}

type Opening = NodeOf<"JSXOpeningElement">;
type Element = NodeOf<"JSXElement">;

/** An attribute's value when it is written as a string, in quotes or in braces. */
function attributeText(element: Opening, name: string, source: ParsedSource): string | undefined {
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

/**
 * Whether a button is a row that opens something: it holds parts of its own (a `<span>`) and a chevron of its own. A
 * step button ("Next" and its arrow) holds no part, so it is not one.
 */
function isOpeningRow(element: Element, source: ParsedSource): boolean {
  if (source.textOf(element.openingElement.name) !== "button") return false;
  const children = element.children.filter(
    (child) => !(is(child, "JSXText") && (child.raw ?? child.value).trim() === ""),
  );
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
function readsFile(node: NodeOf<"CallExpression">): boolean {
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
function insideNotice(ancestors: readonly Node[], source: ParsedSource): boolean {
  return ancestors.some((parent) => is(parent, "JSXElement") && source.textOf(parent.openingElement.name) === "Notice");
}

/** The expression inside any parentheses. */
function unwrap(node: Node): Node {
  return is(node, "ParenthesizedExpression") ? node.expression : node;
}

/** Whether a dash is written as a value in markup: `{x ? "-" : y}`, or `-` alone as an element's text. */
function writesDash(node: Node, ancestors: readonly Node[]): boolean {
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
function hiddenDisabledButton(element: Opening, ancestors: readonly Node[], source: ParsedSource): boolean {
  const tag = source.textOf(element.name);
  if (tag !== "button" && tag !== "PendingButton") return false;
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
function namesValueCard(element: Opening, source: ParsedSource): boolean {
  return (attributeText(element, "class", source) ?? "").split(/\s+/u).includes("value-card");
}

/** Whether a field element takes Field's attributes: it spreads `control`, as Field's render function hands it. */
function spreadsControl(element: Opening): boolean {
  return element.attributes.some(
    (attribute) =>
      is(attribute, "JSXSpreadAttribute") &&
      is(attribute.argument, "Identifier") &&
      attribute.argument.name === "control",
  );
}

/** Whether the file declares its own function or value named `name`, so a call to it is not the browser's. */
function declares(source: ParsedSource, name: string): boolean {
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

const isText = (node: Node): boolean => stringValue(node) !== undefined || is(node, "TemplateLiteral");

const isNumber = (node: Node, value: string): boolean =>
  is(node, "Literal") && typeof node.value === "number" && node.raw === value;

/** The side of a comparison that is not the number `value`, when the condition compares with it. */
function comparedWith(condition: Node, value: string): Node | undefined {
  const node = unwrap(condition);
  if (!is(node, "BinaryExpression") || !EQUALITY.includes(node.operator)) return undefined;
  if (isNumber(node.right, value)) return node.left;
  if (isNumber(node.left, value)) return node.right;
  return undefined;
}

/** Whether a branch writes the count itself in front: "1 minute ago", or `${String(count)} minutes ago`. */
function writesCount(branch: Node, count: string, source: ParsedSource): boolean {
  const plain = stringValue(branch);
  if (plain !== undefined) return /^1\s/u.test(plain);
  if (!is(branch, "TemplateLiteral") || branch.expressions.length === 0 || branch.quasis[0]?.value.cooked !== "")
    return false;
  const first = source.textOf(branch.expressions[0] as Node).replace(/\s/gu, "");
  return first === count || first === `String(${count})`;
}

/** Whether a condition compares something with the number `value`, on either side. */
function comparesWith(condition: Node, value: string, operators: readonly string[]): boolean {
  const node = unwrap(condition);
  if (!is(node, "BinaryExpression")) return false;
  if (!operators.includes(node.operator)) return false;
  return [node.left, node.right].some((side) => isNumber(side, value));
}

const EQUALITY = ["===", "!=="];
const ORDER = [">", "<", ">=", "<="];

/** Whether a branch, or a branch of a conditional inside it, is the word "gain" or "loss". */
function namesTone(node: Node): boolean {
  const inner = unwrap(node);
  if (is(inner, "Literal") && typeof inner.value === "string") return inner.value === "gain" || inner.value === "loss";
  return is(inner, "ConditionalExpression") && (namesTone(inner.consequent) || namesTone(inner.alternate));
}

/** Whether a function given to a timer moves focus: it calls `.focus(` somewhere in its body. */
function focuses(node: Node): boolean {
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
function calledName(callee: Node): string | undefined {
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

/** Every place in one file that writes by hand what a shared component owns. */
export function findings(file: SharedFile): Finding[] {
  const source = parseSource(file.path, file.text);
  const ownConfirm = declares(source, "confirm");
  const found: Finding[] = [];
  const add = (rule: string, node: Node): void => {
    found.push({ rule, line: source.lineAt(node.start) });
  };
  walk(source.program, (node, ancestors) => {
    if (is(node, "JSXElement") && isOpeningRow(node, source)) add("open-row-by-hand", node);
    if (writesDash(node, ancestors)) add("missing-value-by-hand", node);
    if (is(node, "JSXOpeningElement")) {
      const tag = source.textOf(node.name);
      const intrinsic = /^[a-z]/.test(tag);
      const role = intrinsic ? attributeText(node, "role", source) : undefined;
      const live = node.attributes.some(
        (attribute) => is(attribute, "JSXAttribute") && source.textOf(attribute.name) === "aria-live",
      );
      if (tag === "details") add("details-by-hand", node);
      if (hiddenDisabledButton(node, ancestors.slice(0, -1), source)) add("reveal-gate-by-hand", node);
      if ((tag === "ul" || tag === "ol") && insideNotice(ancestors, source)) add("issue-list-by-hand", node);
      if (tag === "Field" && attributeText(node, "label", source) === "ISIN") add("isin-field-by-hand", node);
      if (intrinsic && namesValueCard(node, source)) add("value-card-by-hand", node);
      if (intrinsic && (live || role === "status" || role === "alert" || role === "log"))
        add("live-region-by-hand", node);
      if (FIELD_TAGS.has(tag)) {
        const type = tag === "input" ? attributeText(node, "type", source) : undefined;
        const typeRule = type === undefined ? undefined : TYPE_RULES[type];
        if (typeRule !== undefined) add(typeRule, node);
        if (!spreadsControl(node)) add("field-control", node);
      }
    } else if (is(node, "CallExpression")) {
      const callee = node.callee;
      const browserConfirm =
        (is(callee, "Identifier") && callee.name === "confirm" && !ownConfirm) ||
        (is(callee, "MemberExpression") &&
          !callee.computed &&
          is(callee.property, "Identifier") &&
          callee.property.name === "confirm" &&
          is(callee.object, "Identifier") &&
          ["window", "globalThis", "self"].includes(callee.object.name));
      if (browserConfirm) add("browser-confirm", node);
      if (readsFile(node)) add("file-read-by-hand", node);
      const timer = calledName(callee);
      const [callback] = node.arguments;
      if (
        timer !== undefined &&
        TIMERS.has(timer) &&
        callback !== undefined &&
        (is(callback, "ArrowFunctionExpression") || is(callback, "FunctionExpression")) &&
        focuses(callback)
      )
        add("focus-after-frame", node);
    } else if (is(node, "ConditionalExpression")) {
      const counted = comparedWith(node.test, "1");
      if (
        counted !== undefined &&
        isText(node.consequent) &&
        isText(node.alternate) &&
        [node.consequent, node.alternate].some((branch) =>
          writesCount(branch, source.textOf(counted).replace(/\s/gu, ""), source),
        )
      )
        add("plural-by-hand", node);
      if (
        comparesWith(node.test, "0", [...ORDER, ...EQUALITY]) &&
        (namesTone(node.consequent) || namesTone(node.alternate))
      )
        add("tone-by-hand", node);
    } else if (stringValue(node) === "beforeunload") {
      add("before-unload", node);
    } else if (stringValue(node)?.includes("prefers-reduced-motion") === true) {
      add("reduced-motion-by-hand", node);
    } else if (is(node, "NewExpression") && is(node.callee, "Identifier") && node.callee.name === "FileReader") {
      add("file-read-by-hand", node);
    } else if (
      is(node, "NewExpression") &&
      is(node.callee, "Identifier") &&
      node.callee.name === "Date" &&
      node.arguments.length === 0
    ) {
      add("today-by-hand", node);
    }
  });
  return found;
}

interface Waiver {
  readonly rule: string;
  readonly reason: string;
  readonly line: number;
}

function waivers(text: string): Waiver[] {
  return text.split("\n").flatMap((line, index) =>
    [...line.matchAll(WAIVER)].map((match) => ({
      rule: match[1] ?? "",
      reason: (match[2] ?? "").replace(/\}\s*$/u, "").trim(),
      line: index + 1,
    })),
  );
}

/** Whether a line holds only a comment, so a run of them above a finding can carry its waivers. */
const isCommentLine = (line: string): boolean => /^\s*(\/\/|\/\*|\*|\{\s*\/\*)/.test(line);

/**
 * Rules: one per entry of RULES (the pattern written outside its component), plus `unknown-waiver`,
 * `waiver-without-reason` and `unused-waiver`. A waiver excuses the same rule on the next line that is not a comment.
 */
export function sharedProblems(files: readonly SharedFile[]): string[] {
  const problems: string[] = [];
  for (const file of files.filter((candidate) => isChecked(candidate.path))) {
    const local = file.path.slice(WEB.length);
    const lines = file.text.split("\n");
    const excuses = waivers(file.text);
    const used = new Set<Waiver>();
    for (const finding of findings(file)) {
      const rule = RULES[finding.rule];
      if (rule === undefined || rule.allowed.includes(local)) continue;
      let above = finding.line - 1;
      let excused = false;
      while (above >= 1 && isCommentLine(lines[above - 1] ?? "")) {
        const waiver = excuses.find(
          (candidate) => candidate.line === above && candidate.rule === finding.rule && candidate.reason !== "",
        );
        if (waiver !== undefined) {
          used.add(waiver);
          excused = true;
        }
        above -= 1;
      }
      if (!excused) problems.push(`${finding.rule} ${file.path}:${String(finding.line)}: ${rule.use}`);
    }
    for (const waiver of excuses) {
      const where = `${file.path}:${String(waiver.line)}`;
      if (RULES[waiver.rule] === undefined) problems.push(`unknown-waiver ${where}: no rule is named ${waiver.rule}`);
      else if (waiver.reason === "") problems.push(`waiver-without-reason ${where}: say why ${waiver.rule} is excused`);
      else if (!used.has(waiver)) problems.push(`unused-waiver ${where}: nothing here breaks ${waiver.rule}`);
    }
  }
  return problems;
}
