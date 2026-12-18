// Enforces the shared-component contract (docs/design/components.md, Guardrails): what a shared component owns is
// not written by hand again. The rules and their exceptions are in shared-policy.ts.

import { readFileSync } from "node:fs";
import process from "node:process";
import { isChecked, sharedProblems } from "./shared-policy.ts";
import { trackedFiles } from "../../lib/tracked-files.ts";

const files = trackedFiles()
  .filter(isChecked)
  .map((path) => ({ path, text: readFileSync(path, "utf8") }));
const problems = sharedProblems(files);
if (problems.length > 0) {
  console.error(
    `Shared component check failed: ${String(problems.length)} problems. See docs/design/components.md.\n${problems.join("\n")}`,
  );
  process.exit(1);
}
console.log(
  `Shared component check passed: ${String(files.length)} files, nothing a shared component owns is written by hand.`,
);
