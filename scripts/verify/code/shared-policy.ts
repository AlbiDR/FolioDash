// The shared-component contract as pure functions (docs/design/components.md, Guardrails). Once a shared component
// exists, the thing it replaces may not be written by hand again: each rule names a pattern, the files where it may
// appear (the component itself), and the component to use instead. A real exception is written beside the code as
// `// shared-allow <rule>: <reason>` (or `{/* ... */}` in markup) on the lines just above it; an exception with no
// reason, an unknown rule or nothing left to excuse is itself a problem, so none can outlive the code it excused.

import ts from "typescript";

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
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const tag = node.tagName.getText(source);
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
    } else if (ts.isStringLiteralLike(node) && node.text === "beforeunload") {
      add("before-unload", node);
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
