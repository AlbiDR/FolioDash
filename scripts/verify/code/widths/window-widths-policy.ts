// The window widths the interface may answer to (docs/design/ui-system.md, UI-40): a media query on the window's width is
// written as one of the queries of the named list, in a stylesheet and in a script. Pure functions; style.ts runs them.

import { WINDOW_WIDTHS } from "../../../../src/interfaces/web/shared/ui/window/window-widths.ts";

/** Where the list itself is written. */
export const WINDOW_WIDTHS_FILE = "src/interfaces/web/shared/ui/window/window-widths.ts";

const NAMED: readonly string[] = Object.values(WINDOW_WIDTHS).flatMap(({ upTo, from }) => [upTo, from]);
/** A condition on a width, in either way of writing it: `(max-width: 48rem)` and `(width <= 48rem)`. */
const ON_WIDTH = /(?<![\w-])(?:min-|max-)?(?:device-)?(?:width|inline-size)(?![\w-])/u;
/** The same in a script, where only a condition with a size counts: `(width > 0)` compares a number. */
const SCRIPT_QUERY = /\((?:min-|max-)?(?:device-)?(?:width|inline-size)\s*(?::|[<>]=?)[^)]*\d(?:rem|em|px)[^)]*\)/gu;

interface SourceFile {
  readonly path: string;
  readonly text: string;
}

/** Rule `window-width`: every media query on the window's width that is not on the list, with its file. */
export function windowWidthProblems(files: readonly SourceFile[]): string[] {
  const problems: string[] = [];
  for (const { path, text } of files) {
    if (path === WINDOW_WIDTHS_FILE || /\.test\.tsx?$/u.test(path)) continue;
    const code = text.replace(/\/\*[\s\S]*?\*\//gu, "");
    if (/\.tsx?$/u.test(path)) {
      // A script names the width, so even a query of the list is not written out there.
      for (const [query] of code.replace(/^\s*\/\/.*$/gmu, "").matchAll(SCRIPT_QUERY))
        problems.push(`window-width ${path} ${query}`);
      continue;
    }
    for (const match of code.matchAll(/@media\b([^{]*)\{/gu)) {
      const query = (match[1] ?? "").replace(/\s+/gu, " ").trim();
      const rest = NAMED.reduce((left, named) => left.replaceAll(named, "()"), query);
      // The other side of a width has a query of its own, so none is written as `not` the first.
      if (ON_WIDTH.test(rest) || /\bnot \(\)/u.test(rest)) problems.push(`window-width ${path} ${query}`);
    }
  }
  return problems.sort();
}
