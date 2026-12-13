// Enforces the naming and size contract (docs/architecture/naming-contract.md). The record of tolerated violations
// is empty, so the check is plainly blocking (docs/architecture/cleanstack.md STD-6): any violation fails.
//   npm run verify:structure

import { readFileSync } from "node:fs";
import process from "node:process";
import { parseStructureOptions, structureViolations, type CodeFile } from "./structure-policy.ts";
import { trackedFiles } from "../../lib/tracked-files.ts";

const CONFIG = "config/structure.json";

const options = parseStructureOptions(readFileSync(CONFIG, "utf8"), CONFIG);
const paths = trackedFiles().filter(
  (file) =>
    options.namedAreas.some((area) => file.startsWith(`${area}/`)) &&
    options.codeExtensions.some((extension) => file.endsWith(extension)),
);
const files: CodeFile[] = paths.map((path) => ({
  path,
  lines: readFileSync(path, "utf8").split("\n").length - 1,
}));
const current = structureViolations(files, options);
if (current.length > 0) {
  console.error(
    `Structure check failed: ${String(current.length)} violations of docs/architecture/naming-contract.md.\n${current.join("\n")}`,
  );
  process.exit(1);
}
console.log(`Structure check passed: ${String(files.length)} code files, no violation.`);
