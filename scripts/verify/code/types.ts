// Type-checks the four projects with TypeScript 7, the native compiler.
// It runs the compiler by path because the compatibility build installed as `typescript-6` (the
// parser the repository scripts still use, see docs/operations/dependencies.md) pulls in an older
// `tsc` that npm links over `node_modules/.bin/tsc`.

import { execFileSync } from "node:child_process";
import process from "node:process";

const PROJECTS = ["tsconfig.json", "tsconfig.web.json", "tsconfig.scripts.json", "tsconfig.worker.json"];

for (const project of PROJECTS) {
  try {
    execFileSync(process.execPath, ["node_modules/typescript/bin/tsc", "--project", `config/${project}`], {
      stdio: "inherit",
    });
  } catch {
    console.error(`Type check failed: config/${project}`);
    process.exit(1);
  }
}
console.log(`Type check passed: ${String(PROJECTS.length)} projects, TypeScript 7.`);
