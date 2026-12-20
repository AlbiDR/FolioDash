// The shared-component contract as pure functions (docs/design/components.md, Guardrails). Once a shared component
// exists, the thing it replaces may not be written by hand again: each rule names a pattern, the files where it may
// appear (the component itself), and the component to use instead. A real exception is written beside the code as
// `// shared-allow <rule>: <reason>` (or `{/* ... */}` in markup) on the lines just above it; an exception with no
// reason, an unknown rule or nothing left to excuse is itself a problem, so none can outlive the code it excused.

import ts from "typescript-6";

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

function attributeText(element: ts.JsxOpeningLikeElement, name: string): string | undefined {
  for (const attribute of element.attributes.properties) {
    if (!ts.isJsxAttribute(attribute) || attribute.name.getText() !== name) continue;
    const value = attribute.initializer;
    if (value !== undefined && ts.isStringLiteral(value)) return value.text;
    if (value !== undefined && ts.isJsxExpression(value) && value.expression !== undefined)
      return ts.isStringLiteral(value.expression) ? value.expression.text : undefined;
  }
  return undefined;
}

/**
 * Whether a button is a row that opens something: it holds parts of its own (a `<span>`) and a chevron of its own. A
 * step button ("Next" and its arrow) holds no part, so it is not one.
 */
function isOpeningRow(element: ts.JsxElement, source: ts.SourceFile): boolean {
  if (element.openingElement.tagName.getText(source) !== "button") return false;
  const children = element.children.filter((child) => !(ts.isJsxText(child) && child.containsOnlyTriviaWhiteSpaces));
  const chevron = children.some(
    (child) =>
      ts.isJsxSelfClosingElement(child) &&
      child.tagName.getText(source) === "Icon" &&
      attributeText(child, "name") === "chevron",
  );
  const parts = children.some(
    (child) => ts.isJsxElement(child) && child.openingElement.tagName.getText(source) === "span",
  );
  return chevron && parts;
}

/** Whether a call reads a chosen file by hand: `file.text()`, `upload.arrayBuffer()` and the like, on a name ending in "file". */
function readsFile(node: ts.CallExpression): boolean {
  const callee = node.expression;
  return (
    ts.isPropertyAccessExpression(callee) &&
    FILE_READS.has(callee.name.text) &&
    ts.isIdentifier(callee.expression) &&
    /file$/iu.test(callee.expression.text)
  );
}

/** Whether a list sits inside a Notice: the element is a `<ul>` or `<ol>` with a `<Notice>` among its ancestors. */
function insideNotice(node: ts.Node, source: ts.SourceFile): boolean {
  for (let parent = node.parent; !ts.isSourceFile(parent); parent = parent.parent) {
    if (ts.isJsxElement(parent) && parent.openingElement.tagName.getText(source) === "Notice") return true;
  }
  return false;
}

/** Whether a dash is written as a value in markup: `{x ? "-" : y}`, or `-` alone as an element's text. */
function writesDash(node: ts.Node): boolean {
  if (ts.isJsxText(node)) return node.text.trim() === "-";
  if (!ts.isStringLiteral(node) || node.text !== "-") return false;
  let parent = node.parent;
  while (ts.isParenthesizedExpression(parent) || ts.isConditionalExpression(parent)) parent = parent.parent;
  return ts.isJsxExpression(parent);
}

/** Whether an expression turns on `hidden`, the privacy choice: `hidden || busy`, `busy || hidden`. */
function mentionsHidden(node: ts.Expression): boolean {
  const inner = ts.isParenthesizedExpression(node) ? node.expression : node;
  if (ts.isIdentifier(inner)) return inner.text === "hidden";
  return (
    ts.isBinaryExpression(inner) &&
    inner.operatorToken.kind === ts.SyntaxKind.BarBarToken &&
    (mentionsHidden(inner.left) || mentionsHidden(inner.right))
  );
}

/** Whether a button is turned off while amounts are hidden, outside the RevealGate that offers to show them. */
function hiddenDisabledButton(element: ts.JsxOpeningLikeElement, source: ts.SourceFile): boolean {
  const tag = element.tagName.getText(source);
  if (tag !== "button" && tag !== "PendingButton") return false;
  const disabled = element.attributes.properties.find(
    (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "disabled",
  );
  const value = disabled !== undefined && ts.isJsxAttribute(disabled) ? disabled.initializer : undefined;
  if (value === undefined || !ts.isJsxExpression(value) || value.expression === undefined) return false;
  if (!mentionsHidden(value.expression)) return false;
  for (let parent = element.parent; !ts.isSourceFile(parent); parent = parent.parent) {
    if (ts.isJsxElement(parent) && parent.openingElement.tagName.getText(source) === "RevealGate") return false;
  }
  return true;
}

/** Whether a class attribute names the value card itself (`value-card`), not one of its parts (`value-card-title`). */
function namesValueCard(element: ts.JsxOpeningLikeElement): boolean {
  return (attributeText(element, "class") ?? "").split(/\s+/u).includes("value-card");
}

/** Whether a field element takes Field's attributes: it spreads `control`, as Field's render function hands it. */
function spreadsControl(element: ts.JsxOpeningLikeElement): boolean {
  return element.attributes.properties.some(
    (attribute) =>
      ts.isJsxSpreadAttribute(attribute) &&
      ts.isIdentifier(attribute.expression) &&
      attribute.expression.text === "control",
  );
}

/** Whether the file declares its own function or value named `name`, so a call to it is not the browser's. */
function declares(source: ts.SourceFile, name: string): boolean {
  let found = false;
  const visit = (node: ts.Node): void => {
    if (
      (ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node) || ts.isParameter(node)) &&
      node.name !== undefined &&
      ts.isIdentifier(node.name) &&
      node.name.text === name
    )
      found = true;
    if (!found) ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

const isText = (node: ts.Node): boolean =>
  ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node) || ts.isTemplateExpression(node);

/** The side of a comparison that is not the number `value`, when the condition compares with it. */
function comparedWith(condition: ts.Expression, value: string): ts.Expression | undefined {
  const node = ts.isParenthesizedExpression(condition) ? condition.expression : condition;
  if (!ts.isBinaryExpression(node) || !EQUALITY.includes(node.operatorToken.kind)) return undefined;
  if (ts.isNumericLiteral(node.right) && node.right.text === value) return node.left;
  if (ts.isNumericLiteral(node.left) && node.left.text === value) return node.right;
  return undefined;
}

/** Whether a branch writes the count itself in front: "1 minute ago", or `${String(count)} minutes ago`. */
function writesCount(branch: ts.Expression, count: string, source: ts.SourceFile): boolean {
  if (ts.isStringLiteral(branch) || ts.isNoSubstitutionTemplateLiteral(branch)) return /^1\s/u.test(branch.text);
  if (!ts.isTemplateExpression(branch) || branch.head.text !== "") return false;
  const first = branch.templateSpans[0]?.expression.getText(source).replace(/\s/gu, "");
  return first === count || first === `String(${count})`;
}

/** Whether a condition compares something with the number `value`, on either side. */
function comparesWith(condition: ts.Expression, value: string, operators: readonly ts.SyntaxKind[]): boolean {
  const node = ts.isParenthesizedExpression(condition) ? condition.expression : condition;
  if (!ts.isBinaryExpression(node)) return false;
  if (!operators.includes(node.operatorToken.kind)) return false;
  return [node.left, node.right].some((side) => ts.isNumericLiteral(side) && side.text === value);
}

const EQUALITY = [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken];
const ORDER = [
  ts.SyntaxKind.GreaterThanToken,
  ts.SyntaxKind.LessThanToken,
  ts.SyntaxKind.GreaterThanEqualsToken,
  ts.SyntaxKind.LessThanEqualsToken,
];

/** Whether a branch, or a branch of a conditional inside it, is the word "gain" or "loss". */
function namesTone(node: ts.Expression): boolean {
  const inner = ts.isParenthesizedExpression(node) ? node.expression : node;
  if (ts.isStringLiteral(inner)) return inner.text === "gain" || inner.text === "loss";
  return ts.isConditionalExpression(inner) && (namesTone(inner.whenTrue) || namesTone(inner.whenFalse));
}

/** Whether a function given to a timer moves focus: it calls `.focus(` somewhere in its body. */
function focuses(node: ts.Node): boolean {
  let found = false;
  const visit = (child: ts.Node): void => {
    if (
      ts.isCallExpression(child) &&
      ts.isPropertyAccessExpression(child.expression) &&
      child.expression.name.text === "focus"
    )
      found = true;
    if (!found) ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

/** The name a call is made by: `f(...)`, `window.f(...)` or `x?.f(...)`, otherwise nothing. */
function calledName(callee: ts.Expression): string | undefined {
  if (ts.isIdentifier(callee)) return callee.text;
  if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
    return ["window", "globalThis", "self"].includes(callee.expression.text) ? callee.name.text : undefined;
  }
  return undefined;
}

/** Every place in one file that writes by hand what a shared component owns. */
export function findings(file: SharedFile): Finding[] {
  const source = ts.createSourceFile(
    file.path,
    file.text,
    ts.ScriptTarget.Latest,
    true,
    file.path.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const ownConfirm = declares(source, "confirm");
  const found: Finding[] = [];
  const add = (rule: string, node: ts.Node): void => {
    found.push({ rule, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1 });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxElement(node) && isOpeningRow(node, source)) add("open-row-by-hand", node);
    if (writesDash(node)) add("missing-value-by-hand", node);
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
      const intrinsic = /^[a-z]/.test(tag);
      const role = intrinsic ? attributeText(node, "role") : undefined;
      const live = node.attributes.properties.some(
        (attribute) => ts.isJsxAttribute(attribute) && attribute.name.getText(source) === "aria-live",
      );
      if (tag === "details") add("details-by-hand", node);
      if (hiddenDisabledButton(node, source)) add("reveal-gate-by-hand", node);
      if ((tag === "ul" || tag === "ol") && insideNotice(node, source)) add("issue-list-by-hand", node);
      if (tag === "Field" && attributeText(node, "label") === "ISIN") add("isin-field-by-hand", node);
      if (intrinsic && namesValueCard(node)) add("value-card-by-hand", node);
      if (intrinsic && (live || role === "status" || role === "alert" || role === "log"))
        add("live-region-by-hand", node);
      if (FIELD_TAGS.has(tag)) {
        const type = tag === "input" ? attributeText(node, "type") : undefined;
        const typeRule = type === undefined ? undefined : TYPE_RULES[type];
        if (typeRule !== undefined) add(typeRule, node);
        if (!spreadsControl(node)) add("field-control", node);
      }
    } else if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const browserConfirm =
        (ts.isIdentifier(callee) && callee.text === "confirm" && !ownConfirm) ||
        (ts.isPropertyAccessExpression(callee) &&
          callee.name.text === "confirm" &&
          ts.isIdentifier(callee.expression) &&
          ["window", "globalThis", "self"].includes(callee.expression.text));
      if (browserConfirm) add("browser-confirm", node);
      if (readsFile(node)) add("file-read-by-hand", node);
      const timer = calledName(callee);
      const [callback] = node.arguments;
      if (
        timer !== undefined &&
        TIMERS.has(timer) &&
        callback !== undefined &&
        (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) &&
        focuses(callback)
      )
        add("focus-after-frame", node);
    } else if (ts.isConditionalExpression(node)) {
      const counted = comparedWith(node.condition, "1");
      if (
        counted !== undefined &&
        isText(node.whenTrue) &&
        isText(node.whenFalse) &&
        [node.whenTrue, node.whenFalse].some((branch) =>
          writesCount(branch, counted.getText(source).replace(/\s/gu, ""), source),
        )
      )
        add("plural-by-hand", node);
      if (
        comparesWith(node.condition, "0", [...ORDER, ...EQUALITY]) &&
        (namesTone(node.whenTrue) || namesTone(node.whenFalse))
      )
        add("tone-by-hand", node);
    } else if (ts.isStringLiteralLike(node) && node.text === "beforeunload") {
      add("before-unload", node);
    } else if (ts.isStringLiteralLike(node) && node.text.includes("prefers-reduced-motion")) {
      add("reduced-motion-by-hand", node);
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "FileReader") {
      add("file-read-by-hand", node);
    } else if (
      ts.isNewExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "Date" &&
      (node.arguments === undefined || node.arguments.length === 0)
    ) {
      add("today-by-hand", node);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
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
