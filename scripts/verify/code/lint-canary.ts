// Proves the linter still catches what it is configured to catch (STD-5 to STD-14 rest on it).
// tests/lint-canary/ holds one deliberate violation per rule; every rule in config/oxlint.json
// must report at least one diagnostic there. A rule that silently stops firing (a renamed rule,
// a wrong tsconfig, a dropped type-aware backend) fails here instead of going unnoticed.
// Two rules cannot be seeded: no-delete-var and no-nonoctal-decimal-escape are syntax errors in a module.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";

const NOT_SEEDABLE = new Set(["no-delete-var", "no-nonoctal-decimal-escape"]);
const CONFIG = "config/oxlint.json";

interface Config {
  readonly rules: Record<string, unknown>;
}
interface Report {
  readonly diagnostics: readonly { readonly code?: string }[];
}

const config = JSON.parse(readFileSync(CONFIG, "utf8")) as Config;
let output: string;
try {
  output = execFileSync("npx", ["oxlint", "-c", CONFIG, "-f", "json", "tests/lint-canary"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
  });
} catch (error) {
  // oxlint exits 1 when it finds problems, which is the point; its report is still on stdout.
  const stdout = (error as { stdout?: unknown }).stdout;
  if (typeof stdout !== "string" || stdout === "") throw error;
  output = stdout;
}

const report = JSON.parse(output) as Report;
const fired = new Set(
  report.diagnostics.flatMap(({ code }) =>
    code === undefined ? [] : [code.replace(/^typescript\((.*)\)$/, "typescript/$1").replace(/^eslint\((.*)\)$/, "$1")],
  ),
);
const silent = Object.keys(config.rules).filter((rule) => !fired.has(rule) && !NOT_SEEDABLE.has(rule));

if (silent.length > 0) {
  console.error(
    `Lint canary failed: ${String(silent.length)} configured rule(s) reported nothing on tests/lint-canary:`,
  );
  for (const rule of silent) console.error(`  ${rule}`);
  process.exit(1);
}
console.log(
  `Lint canary passed: all ${String(Object.keys(config.rules).length - NOT_SEEDABLE.size)} seedable rules fire.`,
);
