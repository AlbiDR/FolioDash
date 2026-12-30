// The shared-component contract as pure functions (docs/design/components.md, Guardrails). Once a shared component
// exists, the thing it replaces may not be written by hand again: each rule names a pattern, the files where it may
// appear (the component itself), and the component to use instead. A real exception is written beside the code as
// `// shared-allow <rule>: <reason>` (or `{/* ... */}` in markup) on the lines just above it; an exception with no
// reason, an unknown rule or nothing left to excuse is itself a problem, so none can outlive the code it excused.

import { is, parseSource, stringValue, walk } from "../../lib/source-ast.ts";
import type { Node } from "../../lib/source-ast.ts";
import {
  attributeText,
  calledName,
  comparedWith,
  comparesWith,
  declares,
  EQUALITY,
  focuses,
  hiddenDisabledButton,
  holdsOnlyIcon,
  holdsTwoLengths,
  insideNotice,
  isButton,
  isOpeningRow,
  isText,
  namesCard,
  namesLevel,
  namesTone,
  namesValueCard,
  ORDER,
  readsFile,
  spreadsControl,
  wordsByWidth,
  writesCount,
  writesDash,
} from "./patterns/shared-patterns.ts";
import { moneyInStages, pairsLengths } from "./patterns/staged-words.ts";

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
    use: "Draw the control through Field (shared/controls/field.tsx), spreading its `control`, or use AmountField, DateField, SelectField, CheckField, AnswerTrack or FilePicker.",
    allowed: [
      "shared/controls/choices/check-field.tsx",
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
    use: "Use CheckField (shared/controls/choices/check-field.tsx). A tick never unlocks an action: that is ConsentAction.",
    allowed: ["shared/controls/choices/check-field.tsx"],
  },
  "radio-input": {
    use: "Use YesOrNo (shared/controls/choices/yes-or-no.tsx) or RangeSelector (shared/ui/range-selector.tsx).",
    allowed: [],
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
    use: "Use FundDraftFields (presentation/fund-fields/fund-draft-fields.tsx), so the ISIN box is never corrected by the keyboard.",
    allowed: ["presentation/fund-fields/fund-draft-fields.tsx"],
  },
  "value-card-by-hand": {
    use: "Use ValueCard (features/overview/cards/value-card.tsx), so every value card has the same title line, value and ledger.",
    allowed: ["features/overview/cards/value-card.tsx"],
  },
  "missing-value-by-hand": {
    use: "Pass null to Amount or Percent, or use MissingValue (presentation/missing-value.tsx), so a missing value is named for a screen reader and never read as a minus sign.",
    allowed: ["presentation/missing-value.tsx"],
  },
  "reveal-gate-by-hand": {
    use: "Wrap the action in RevealGate (presentation/privacy/reveal-gate.tsx), so while amounts are hidden a button that shows them stands in its place.",
    allowed: [],
  },
  "button-by-hand": {
    use: "Use Button (shared/controls/actions/button.tsx) with its level, IconButton for an icon alone, or the component for the kind of action: PendingButton, ConfirmAction, ConsentAction or OpenRow.",
    allowed: ["shared/controls/actions/button.tsx"],
  },
  "card-by-hand": {
    use: "Use Card (shared/controls/cards/card.tsx) with its title, words, state and controls, or CardHeader where there is no card.",
    allowed: ["shared/controls/cards/card.tsx", "shared/controls/cards/card-header.tsx"],
  },
  "length-stages-by-hand": {
    use: "Give LengthStages (shared/ui/words/length-stages.tsx) every length of the words, longest first: it shows the longest that fits.",
    allowed: ["shared/ui/words/length-stages.tsx"],
  },
  "money-in-stages": {
    use: "Draw the amount or percentage beside LengthStages, through Amount, Signed or Percent: words shorten, money never does.",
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
const WAIVER = /shared-allow\s+([a-z-]+)\s*:([^*\n]*)/g;

/** Whether a file is held to the contract: production source of the web interface. */
export function isChecked(path: string): boolean {
  return path.startsWith(WEB) && /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.includes("/browser/");
}

interface Finding {
  readonly rule: string;
  readonly line: number;
}

/** Every place in one file that writes by hand what a shared component owns. */
export function findings(file: SharedFile): Finding[] {
  const source = parseSource(file.path, file.text);
  const ownConfirm = declares(source, "confirm");
  const found: Finding[] = [];
  const add = (rule: string, node: Node): void => {
    found.push({ rule, line: source.lineAt(node.start) });
  };
  for (const money of moneyInStages(source)) add("money-in-stages", money);
  walk(source.program, (node, ancestors) => {
    if (pairsLengths(node, source)) add("length-stages-by-hand", node);
    if (is(node, "JSXElement") && isOpeningRow(node, source)) add("open-row-by-hand", node);
    if (is(node, "JSXElement") && holdsOnlyIcon(node, source)) add("button-by-hand", node);
    if (is(node, "JSXElement") && holdsTwoLengths(node, source)) add("length-stages-by-hand", node);
    if (writesDash(node, ancestors)) add("missing-value-by-hand", node);
    if (is(node, "JSXOpeningElement")) {
      const tag = source.textOf(node.name);
      // The shared button and card pass every attribute to their element, so they answer to the same rules as an element.
      const intrinsic = /^[a-z]/.test(tag) || isButton(tag) || tag === "Card";
      const role = intrinsic ? attributeText(node, "role", source) : undefined;
      const live = node.attributes.some(
        (attribute) => is(attribute, "JSXAttribute") && source.textOf(attribute.name) === "aria-live",
      );
      if (tag === "details") add("details-by-hand", node);
      if (tag === "button" || namesLevel(node, source)) add("button-by-hand", node);
      if (namesCard(node, source)) add("card-by-hand", node);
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
      if (wordsByWidth(node)) add("length-stages-by-hand", node);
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
