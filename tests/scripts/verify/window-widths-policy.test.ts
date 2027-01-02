import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { WINDOW_WIDTHS_FILE, windowWidthProblems } from "../../../scripts/verify/code/widths/window-widths-policy";
import { WINDOW_WIDTHS } from "../../../src/interfaces/web/shared/ui/window/window-widths";

const check = (text: string, path = "src/interfaces/web/features/x/x.css"): number =>
  windowWidthProblems([{ path, text }]).length;

describe("window widths", () => {
  it.each([
    "@media (max-width: 47.5rem) { a { color: red; } }",
    "@media (min-width: 47.501rem) and (max-width: 73.75rem) { a { color: red; } }",
    "@media (min-width: 64rem) and (hover: hover) and (pointer: fine) { a { color: red; } }",
    "@media (min-width: 73.751rem) and (min-height: 48rem) { a { color: red; } }",
    "@media (prefers-reduced-motion: no-preference) { a { min-width: 3rem; } }",
    "@container card (max-width: 21.25rem) { a { color: red; } }",
    "/* @media (max-width: 48rem) { */",
  ])("accepts %s", (css) => {
    expect(check(css)).toBe(0);
  });

  it.each([
    "@media (max-width: 48rem) { a { color: red; } }",
    "@media (max-width: 760px) { a { color: red; } }",
    "@media (width <= 47.5rem) { a { color: red; } }",
    "@media (40rem < width < 64rem) { a { color: red; } }",
    "@media not (max-width: 47.5rem) { a { color: red; } }",
    "@media (min-width: 64rem) and (max-width: 80rem) { a { color: red; } }",
    "a { @media (max-width: 23.25rem) { color: red; } }",
  ])("refuses %s", (css) => {
    expect(check(css)).toBe(1);
  });

  it("wants the name in a script, and leaves the list, the tests and a style alone", () => {
    const written = 'const phone = useMediaQuery("(max-width: 47.5rem)");';
    expect(check(written, "src/interfaces/web/app/a.tsx")).toBe(1);
    expect(check(written, "src/interfaces/web/app/a.test.tsx")).toBe(0);
    expect(check(written, WINDOW_WIDTHS_FILE)).toBe(0);
    expect(check('const drawn = (width > 0) && <p style="min-width: 0" />;', "src/interfaces/web/app/a.tsx")).toBe(0);
    expect(check("const phone = useMediaQuery(WINDOW_WIDTHS.phone.upTo);", "src/interfaces/web/app/a.tsx")).toBe(0);
  });

  it("lists every width in the UI system with the size it has in the code", () => {
    const page = readFileSync("docs/design/ui-system.md", "utf8");
    for (const [name, { upTo, from }] of Object.entries(WINDOW_WIDTHS)) {
      // The side with the round number is the size people name.
      const sizes = [upTo, from].map((query) => /[\d.]+(?=rem)/u.exec(query)?.[0] ?? "");
      const size = sizes.find((text) => (text.split(".")[1] ?? "").length < 3) ?? "";
      const row = page.split("\n").find((line) => line.startsWith(`| \`${name}\``));
      expect(row).toContain(`| ${size}rem (`);
    }
  });
});
