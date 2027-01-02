// What the whole page inherits does not follow the window pixel by pixel (docs/design/ui-system.md, UI-64). Pure; style.ts
// runs it.

/** The one place where it may: a phone, whose window is not dragged to another width. */
const PHONE = /^@media \(max-width: (?:23|30|40|47\.5)rem\)$/u;
/** A length that is a share of the window's width, or of its smaller or larger side. */
const OF_WINDOW = /(?<![\w.-])-?[\d.]+[dls]?v(?:w|i|min|max)\b/u;

interface SourceFile {
  readonly path: string;
  readonly text: string;
}

/** Rule `steady-root`: a custom property of the root whose value changes with every pixel of the window's width. */
export function steadyRootProblems(stylesheets: readonly SourceFile[]): string[] {
  const problems: string[] = [];
  for (const { path, text } of stylesheets) {
    const code = text.replace(/\/\*[\s\S]*?\*\//gu, "");
    /** The blocks around the place being read, outermost first. */
    const around: string[] = [];
    for (const [, part = "", end] of code.matchAll(/([^{};]*)([{};])/gu)) {
      const words = part.replace(/\s+/gu, " ").trim();
      const inRoot = around.some((block) => /(?:^|,\s*)(?::root|html)\b/u.test(block));
      if (words.startsWith("--") && inRoot && OF_WINDOW.test(words) && !around.some((block) => PHONE.test(block)))
        problems.push(`steady-root ${path} ${words}`);
      if (end === "{") around.push(words);
      else if (end === "}") around.pop();
    }
  }
  return problems.sort();
}
