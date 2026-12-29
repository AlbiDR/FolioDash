import { readFileSync, readdirSync } from "node:fs";
import { expect, it } from "vitest";

/** Writers of grouped figures that would bring the period back as a thousands mark. */
const PERIOD_GROUPING = /\\B\(\?=[^\n]*["']\.["']|toLocaleString\(\s*["'](?:it|de)\b|useGrouping:\s*["']always["']/u;
const ALLOWED = new Set(["src/interfaces/web/features/overview/model/chart/chart-data.ts"]);

const sources = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory()) return entry.name === "browser" ? [] : sources(path);
    return /(?<!\.test)\.tsx?$/u.test(entry.name) ? [path] : [];
  });

it("marks thousands in one place only: nothing else writes them with a period", () => {
  const found = sources("src").filter((path) => !ALLOWED.has(path) && PERIOD_GROUPING.test(readFileSync(path, "utf8")));
  expect(found).toEqual([]);
});
