import { describe, expect, it } from "vitest";
import { allowedDependency, architectureProblems, pathProblems } from "../../scripts/verify/code/repository-policy";

const core = "src/core/Money.ts";
const app = "src/interfaces/web/app/App.tsx";
const feature = "src/interfaces/web/features/import/ImportView.tsx";
const otherFeature = "src/interfaces/web/features/history/HistoryView.tsx";
const adapter = "src/adapters/google/Rest.ts";
const application = "src/applications/ImportModel.ts";
const shared = "src/interfaces/web/shared/ui/icons.tsx";
const presentation = "src/interfaces/web/presentation/privacy/privacy.tsx";

describe("lean root and artifact policy", () => {
  it("accepts the current entry points and designated homes", () => {
    expect(
      pathProblems([
        "README.md",
        "AGENTS.md",
        ".gitignore",
        "package.json",
        "package-lock.json",
        "tsconfig.json",
        "config/prettier.json",
        "config/tsconfig.json",
        "design/README.md",
        "design/build.mjs",
        "design/tools/split.py",
        "design/data/model.json",
        "docs/README.md",
        core,
        "scripts/build.ts",
        "tests/fixtures/Synthetic.ts",
        ".github/workflows/check-and-release.yml",
      ]),
    ).toEqual([]);
  });
  it.each([
    ".prettierrc",
    ".eslintrc.json",
    ".editorconfig",
    ".gitattributes",
    ".nvmrc",
    ".git-blame-ignore-revs",
    ".vscode/settings.json",
    "NOTES.md",
    "tsconfig.base.json",
    "legacy/main.ts",
    "dist/app.js",
    "docs/export.xlsx",
    "tests/fixtures/account.csv",
    "config/.env.local",
    "src/.DS_Store",
    "config/.clasp.json",
    "docs/release.zip",
    "private/portfolio.json",
    ".Monthly Exports/note.txt",
    "design/build/foliodash.figcraft",
    "design/foliodash.figcraft",
    "design/live.svg",
    "design/start.png",
    "design/export.csv",
  ])("rejects %s", (file) => {
    expect(pathProblems([file]).length).toBeGreaterThan(0);
  });
});

describe("filesystem compartments", () => {
  it.each([
    "docs/build.ts",
    "docs/notes.md",
    "config/screenshot.png",
    "scripts/NOTES.md",
    "tests/export.json",
    "src/adapters/Loose.ts",
    "src/core/NOTES.md",
    "config/vite.test.ts",
  ])("rejects misplaced content %s", (file) => {
    expect(pathProblems([file]).length).toBeGreaterThan(0);
  });
  it("accepts synthetic design mockups as PNG in the design images folder only", () => {
    expect(pathProblems(["docs/design/images/portfolio-variant-d.png"])).toEqual([]);
  });
  it.each([
    "docs/design/portfolio-variant-d.png",
    "docs/architecture/images/diagram.png",
    "docs/design/images/mockup.jpg",
    "docs/design/images/mockup.svg",
    "docs/design/images/Mockup Final.png",
    "docs/design/images/nested/mockup.png",
  ])("rejects a design image outside the exception %s", (file) => {
    expect(pathProblems([file]).length).toBeGreaterThan(0);
  });
  it("rejects filenames that collide on case-insensitive filesystems", () => {
    expect(pathProblems(["src/core/Money.ts", "src/core/money.ts"]).join("\n")).toContain("case-colliding");
    expect(pathProblems(["src/core/Money.ts", "src/Core/Percent.ts"]).join("\n")).toContain("case-colliding");
  });
  it("accepts browser adapters and their adjacent tests", () => {
    expect(pathProblems(["src/adapters/browser/LedgerCache.ts", "src/adapters/browser/LedgerCache.test.ts"])).toEqual(
      [],
    );
  });
});

describe("dependency law", () => {
  it.each([
    [app, feature],
    [app, adapter],
    [feature, application],
    [feature, presentation],
    [presentation, core],
    [presentation, shared],
    [application, core],
    [adapter, application],
    [core, "src/core/Ledger.ts"],
  ])("allows %s -> %s", (from, to) => {
    expect(allowedDependency(from, to)).toBe(true);
  });
  it.each([
    [core, application],
    [application, adapter],
    [adapter, app],
    [feature, app],
    [feature, adapter],
    [feature, otherFeature],
    [shared, core],
    [shared, presentation],
  ])("rejects %s -> %s", (from, to) => {
    expect(allowedDependency(from, to)).toBe(false);
  });
  it.each([
    'import type { X } from "../applications/ImportModel";',
    'export { X } from "../applications/ImportModel";',
    'const module = import("../applications/ImportModel");',
    'type X = import("../applications/ImportModel").X;',
    'const module = require("../applications/ImportModel");',
    'import X = require("../applications/ImportModel");',
  ])("checks every module syntax: %s", (text) => {
    expect(
      architectureProblems([
        { file: core, text },
        { file: application, text: "" },
      ]).join("\n"),
    ).toContain("forbidden dependency");
  });
  it("rejects unresolved aliases, runtime packages in the kernel and nonliteral loading", () => {
    for (const text of [
      'import "@core/Money";',
      'import "node:fs";',
      'import "preact";',
      "import(name);",
      'import "./Absent";',
    ]) {
      expect(architectureProblems([{ file: core, text }]).length).toBeGreaterThan(0);
    }
  });
  it("accepts framework imports and existing local styles in web UI", () => {
    expect(
      architectureProblems([
        { file: app, text: 'import "preact/hooks"; import "./app.css";' },
        { file: "src/interfaces/web/app/app.css", text: "" },
      ]),
    ).toEqual([]);
  });
  it("accepts d3-array and rejects the larger d3 packages it replaced", () => {
    const chart = "src/interfaces/web/presentation/charts/chart.ts";
    expect(architectureProblems([{ file: chart, text: 'import "d3-array";' }])).toEqual([]);
    for (const name of ["d3-scale", "d3-shape"])
      expect(architectureProblems([{ file: chart, text: `import "${name}";` }]).length).toBeGreaterThan(0);
  });
  it("rejects production dependencies on tests, fixtures and unowned source", () => {
    for (const target of ["src/core/Money.test.ts", "tests/fixtures/Synthetic.ts", "src/misc.ts"]) {
      const spec =
        target === "tests/fixtures/Synthetic.ts"
          ? "../../tests/fixtures/Synthetic"
          : target === "src/misc.ts"
            ? "../misc"
            : "./Money.test";
      expect(
        architectureProblems([
          { file: core, text: `import "${spec}";` },
          { file: target, text: "" },
        ]).length,
      ).toBeGreaterThan(0);
    }
  });
  it("detects cycles, including type-only and barrel dependencies", () => {
    expect(
      architectureProblems([
        { file: core, text: 'import type { X } from "./Ledger";' },
        { file: "src/core/Ledger.ts", text: 'export * from "./Money";' },
      ]).join("\n"),
    ).toContain("dependency cycle");
  });
  it("lets adjacent tests cross layers without granting production the same permission", () => {
    expect(
      architectureProblems([
        {
          file: "src/core/Money.test.ts",
          text: 'import "vitest"; import "../../tests/fixtures/Synthetic";',
        },
      ]),
    ).toEqual([]);
  });
});
