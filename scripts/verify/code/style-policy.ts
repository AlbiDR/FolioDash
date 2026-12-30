// The style contract as pure functions (docs/architecture/cleanstack.md UXC-12): one token system owns motion and
// colour, and no layout-forcing property animates. Each violation is a string that names the rule, the file and the
// declaration, so a finding is specific and stable.

export interface StyleFile {
  readonly path: string;
  readonly text: string;
}

/** Files that define the tokens: the only place a duration, an easing or a colour may be written out. */
export const TOKEN_FILES: readonly string[] = ["src/interfaces/web/shared/tokens.css"];

const MOTION_PROPERTY = /^(?:transition|animation)(?:-duration|-delay|-timing-function)?$/;
// Zero is the reduced-motion value and `linear` is a constant rotation: neither is a design choice to tokenise. A drawn
// curve, `linear(…)`, is one, so it lives in the token file like any other easing.
const MOTION_LITERAL =
  /(?<![\w.-])(?:(?:\d*\.?\d*[1-9]\d*m?s|ease(?:-in|-out|-in-out)?)(?![\w-])|cubic-bezier\(|linear\(|steps\()/;
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
// A vendor-prefixed property applies like its standard name, so the rules read it by that name.
const VENDOR_PREFIX = /^-(?:webkit|moz|ms|o)-/;
const KEYFRAMES = /^@(?:-(?:webkit|moz|ms|o)-)?keyframes\b/;
// The rebound easing overshoots its end. It belongs only to the bounded rebound of a selected chart mark, named in the
// same `animation` declaration; hover, press, arrivals and state changes settle without overshoot (FD-029, decision 5).
// The earlier name `--ease-spring` is retired.
const REBOUND_EASING = /var\(\s*--ease-(?:rebound|spring)\b/;
const RETIRED_EASING = /var\(\s*--ease-spring\b/;
/** Names a motion token had before it was named by role. A value under one of them would silently be none at all. */
const RETIRED_MOTION = /(?<![\w-])--(?:duration-[\w-]+|motion-stagger|ease-(?:standard|smooth|arrival))(?![\w-])/gu;
const SELECTION_REBOUND = /(?<![\w-])[\w-]*selection-rebound(?![\w-])/;
// Properties that force layout of other elements when animated, in physical and logical spelling. Transform, opacity
// and paint-only properties are not listed.
const SIDE = "(?:-(?:top|right|bottom|left|block|inline)(?:-(?:start|end))?)?";
const LAYOUT_PROPERTY = new RegExp(
  "(?<![\\w-])(?:" +
    [
      "(?:min-|max-)?(?:width|height|block-size|inline-size)",
      "top|left|right|bottom",
      `inset${SIDE}`,
      `margin${SIDE}`,
      `padding${SIDE}`,
      `border${SIDE}-width`,
      "(?:row-|column-)?gap",
      "flex-basis",
      "font-size|line-height",
      "grid-template-rows|grid-template-columns",
      "stroke-width",
      "all",
    ].join("|") +
    ")(?![\\w-])",
);

/**
 * A deliberate exception is written inside the block, directly above the declaration it covers:
 * `/* style-allow layout-motion: the reason *\/`. It covers that one declaration, needs a real reason, and is a
 * violation when nothing used it, so a waiver cannot outlive the code it excused. Only `layout-motion` and
 * `target-motion` can be waived: a duration, an easing or a colour becomes a token instead.
 */
const WAIVER_COMMENT = /\/\*\s*style-allow\s+([a-z-]+)\s*:([\s\S]*?)\*\//g;
const WAIVER_PROPERTY = "--style-allow-";
const WAIVABLE = new Set(["layout-motion", "target-motion"]);
const MIN_REASON_LENGTH = 12;

// What moves, resizes or shifts the box it is declared on (UXC-14).
const MOVES_BOX = new RegExp(
  `^(?:transform|translate|scale|rotate|zoom|font-size|font-weight|(?:min-|max-)?(?:width|height|block-size|inline-size)|top|left|right|bottom|inset${SIDE}|margin${SIDE}|padding${SIDE}|border${SIDE}-width)$`,
);
const AT_REST = /^(?:none|0(?:px)?(?: 0(?:px)?)?)$/;
/** A press may shrink what is pressed by these tokens alone: the shared contract keeps such a press clickable. */
const PRESS_TOKENS = /^var\(--(?:motion-press|motion-control-press|motion-icon-press|control-sink)\b/;

/** A selector list, or a selector's compounds, split only outside brackets. */
function splitOutside(selector: string, separators: string): string[] {
  const parts: string[] = [""];
  let depth = 0;
  for (const character of selector) {
    if (character === "(" || character === "[") depth += 1;
    else if (character === ")" || character === "]") depth -= 1;
    if (depth === 0 && separators.includes(character)) parts.push("");
    else parts.push(`${parts.pop() ?? ""}${character}`);
  }
  return parts.map((part) => part.trim()).filter((part) => part !== "");
}

/**
 * The states, hover or press, under which a rule styles the very element that senses the pointer: named on the last
 * compound of a selector, or inside its `:has()`. A child that answers, or a pseudo-element drawn for it, is another box.
 */
function sensedStates(stack: readonly string[]): Set<"hover" | "active"> {
  let selectors = [""];
  for (const level of stack) {
    if (level.startsWith("@")) continue;
    selectors = selectors.flatMap((outer) =>
      splitOutside(level, ",").map((inner) =>
        inner.includes("&") ? inner.replaceAll("&", outer) : `${outer} ${inner}`.trim(),
      ),
    );
  }
  const states = new Set<"hover" | "active">();
  for (const selector of selectors) {
    const subject = splitOutside(selector.replace(/\s+/g, " "), " >+~").at(-1) ?? "";
    let counted = subject;
    while (/:not\((?:[^()]|\([^()]*\))*\)/.test(counted))
      counted = counted.replace(/:not\((?:[^()]|\([^()]*\))*\)/, "");
    if (counted.includes("::")) continue;
    if (/:hover\b/.test(counted)) states.add("hover");
    if (/:active\b/.test(counted)) states.add("active");
  }
  return states;
}

const withoutVariables = (value: string): string => value.replace(/var\((?:[^()]|\([^()]*\))*\)/g, "");

/** Every declaration as [property, value, whether it sits inside @keyframes, the rules around it]. Waiver comments are kept as pseudo declarations. */
function declarations(source: string): [string, string, boolean, readonly string[]][] {
  const text = source
    .replace(
      WAIVER_COMMENT,
      (_all, rule: string, reason: string) => ` ${WAIVER_PROPERTY}${rule}: ${reason.replace(/[{};]/g, " ").trim()};`,
    )
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const found: [string, string, boolean, readonly string[]][] = [];
  const stack: string[] = [];
  let buffer = "";
  const take = (): void => {
    const match = /^([a-z-]+)\s*:\s*([\s\S]*)$/.exec(buffer.trim());
    if (match !== null) found.push([match[1] ?? "", match[2] ?? "", stack.some((s) => KEYFRAMES.test(s)), [...stack]]);
    buffer = "";
  };
  for (const character of text) {
    if (character === "{") {
      stack.push(buffer.trim());
      buffer = "";
    } else if (character === "}") {
      take();
      stack.pop();
    } else if (character === ";") take();
    else buffer += character;
  }
  return found;
}

/**
 * Rules: `motion-literal` (a duration or easing written out instead of a token), `raw-color` (a colour written out
 * instead of a token), `layout-motion` (a layout property transitioned or animated) and `rebound-easing` (the
 * overshooting easing used anywhere but a selected chart mark's rebound, or under its retired name), `target-motion`
 * (the element that senses a hover or a press is moved or resized by it, other than by a press token), plus the waiver rules
 * `unknown-waiver`, `waiver-without-reason` and `unused-waiver`. A repeated identical declaration in one file gets a
 * numeric suffix, so a second copy is reported too.
 */
export function styleViolations(files: readonly StyleFile[]): string[] {
  const violations: string[] = [];
  for (const { path, text } of files) {
    if (!path.endsWith(".css") && !path.endsWith(".html")) continue;
    // A standalone page served without the app defines the tokens it uses in its own style block.
    const isTokenFile = TOKEN_FILES.includes(path) || path.endsWith(".html");
    const seen = new Map<string, number>();
    const pending = new Set<string>();
    const add = (rule: string, property: string, value: string): void => {
      const key = `${rule} ${path} ${property}: ${value.replace(/\s+/g, " ").trim().slice(0, 90)}`;
      const count = (seen.get(key) ?? 0) + 1;
      seen.set(key, count);
      violations.push(count === 1 ? key : `${key} #${String(count)}`);
    };
    const unused = (): void => {
      for (const rule of pending) add("unused-waiver", `${WAIVER_PROPERTY}${rule}`, rule);
      pending.clear();
    };
    for (const [property, value, inKeyframes, stack] of declarations(text)) {
      if (property.startsWith(WAIVER_PROPERTY)) {
        const rule = property.slice(WAIVER_PROPERTY.length);
        if (!WAIVABLE.has(rule)) add("unknown-waiver", property, rule);
        else if (value.trim().length < MIN_REASON_LENGTH) add("waiver-without-reason", property, rule);
        else pending.add(rule);
        continue;
      }
      const bare = withoutVariables(value);
      const name = property.replace(VENDOR_PREFIX, "");
      // The token file may write values out, but only in the token definitions themselves.
      const definesToken = isTokenFile && property.startsWith("--");
      if (!definesToken && MOTION_PROPERTY.test(name) && MOTION_LITERAL.test(bare)) {
        add("motion-literal", property, value);
      }
      if (!definesToken && COLOR_LITERAL.test(bare)) add("raw-color", property, value);
      if (
        !definesToken &&
        REBOUND_EASING.test(value) &&
        (RETIRED_EASING.test(value) || name !== "animation" || !SELECTION_REBOUND.test(value))
      ) {
        add("rebound-easing", property, value);
      }
      const animated =
        name === "transition" || name === "transition-property" || name === "will-change"
          ? bare.replace(/\b(?:transform|opacity)\b/g, "")
          : inKeyframes && name !== "opacity" && name !== "transform"
            ? name
            : "";
      if (animated !== "" && LAYOUT_PROPERTY.test(animated)) {
        if (pending.has("layout-motion")) pending.delete("layout-motion");
        else add("layout-motion", property, value);
      }
      if (!inKeyframes && MOVES_BOX.test(name) && !AT_REST.test(value.trim())) {
        const states = sensedStates(stack);
        const pressOnly = !states.has("hover") && PRESS_TOKENS.test(value.trim());
        if (states.size > 0 && !pressOnly) {
          if (pending.has("target-motion")) pending.delete("target-motion");
          else add("target-motion", property, value);
        }
      }
      unused();
    }
    unused();
  }
  return violations.sort();
}

/** Rule `retired-motion-name`: a motion token under a name it no longer has, in a stylesheet, a page or a script. */
export function retiredMotionNames(files: readonly StyleFile[]): string[] {
  return files.flatMap(({ path, text }) =>
    [...new Set(text.match(RETIRED_MOTION))].map((name) => `retired-motion-name ${path} ${name}`),
  );
}

/** A script that starts motion: it builds keyframes, plays them on an element, or asks the shared engine to. */
const ANIMATES = /\.animate\(|\bKeyframe\b|\bcreateMotion\(|\bnew KeyframeEffect\(/;
const SCRIPT_WAIVER = /\/(?:\*|\/)\s*style-allow\s+([a-z-]+)\s*:([^\n]*)/g;
// A keyframe's property with a written value: `height: "12px"`, `left: `${…}px``. A plain number is a measurement.
const SCRIPT_PROPERTY = /(?<![\w.$])([a-z][A-Za-z]*)\s*:\s*(?=["'`])/g;
// An element's own `style` places it and moves nothing.
const INLINE_STYLE = /style=\{\{[\s\S]*?\}\}/g;
const kebab = (name: string): string => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** Where the expression that starts at `from` ends: at the first comma or semicolon outside its own brackets. */
function expressionEnd(text: string, from: number): number {
  let depth = 0;
  for (let at = from; at < text.length; at += 1) {
    const character = text.charAt(at);
    if ("([{".includes(character)) depth += 1;
    else if (")]}".includes(character)) depth -= 1;
    if (depth < 0 || (depth === 0 && ",;".includes(character))) return at;
  }
  return text.length;
}

/**
 * The same rule for a size or a place that a script animates: `layout-motion` for a keyframe with a layout property in a
 * script that starts motion. The waiver is the one the stylesheets use, written directly above the expression it covers,
 * on one line, and it is held to the same rules: known, reasoned and used.
 */
export function scriptViolations(files: readonly StyleFile[]): string[] {
  const violations: string[] = [];
  for (const { path, text: source } of files) {
    const text = source.replace(INLINE_STYLE, "");
    if (!/\.tsx?$/.test(path) || /\.test\.tsx?$/.test(path) || !ANIMATES.test(text)) continue;
    const waivers = [...text.matchAll(SCRIPT_WAIVER)].map((match) => {
      const start = match.index + match[0].length;
      return { rule: match[1] ?? "", reason: match[2] ?? "", start, end: expressionEnd(text, start), used: false };
    });
    for (const match of text.matchAll(SCRIPT_PROPERTY)) {
      const name = kebab(match[1] ?? "");
      if (!LAYOUT_PROPERTY.test(name)) continue;
      const waiver = waivers.find((one) => one.start <= match.index && match.index < one.end);
      if (waiver === undefined) {
        const value = text.slice(match.index + match[0].length).split("\n", 1)[0] ?? "";
        violations.push(`layout-motion ${path} ${name}: ${value.trim().slice(0, 90)}`);
      } else waiver.used = true;
    }
    for (const { rule, reason, used } of waivers) {
      if (!WAIVABLE.has(rule)) violations.push(`unknown-waiver ${path} ${rule}`);
      else if (reason.replace("*/", "").trim().length < MIN_REASON_LENGTH) {
        violations.push(`waiver-without-reason ${path} ${rule}`);
      } else if (!used) violations.push(`unused-waiver ${path} ${rule}`);
    }
  }
  return violations.sort();
}

/** Custom properties defined in a stylesheet, first definition wins, with whitespace normalised. */
function definitions(text: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const [property, value] of declarations(text)) {
    if (property.startsWith("--") && !found.has(property)) found.set(property, value.replace(/\s+/g, " ").trim());
  }
  return found;
}

/**
 * Rule `token-drift`: a standalone page that carries a shared token must give it the same value as the token file, so
 * there is still one token system (UXC-1). Page-only names, such as its own palette, are not compared.
 */
export function tokenDrift(pages: readonly StyleFile[], tokens: StyleFile): string[] {
  const shared = definitions(tokens.text);
  const problems: string[] = [];
  for (const page of pages) {
    for (const [name, value] of definitions(page.text)) {
      const expected = shared.get(name);
      if (expected !== undefined && expected !== value) {
        problems.push(`token-drift ${page.path} ${name}: ${value} differs from ${tokens.path} (${expected})`);
      }
    }
  }
  return problems.sort();
}
