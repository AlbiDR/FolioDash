// Fails when a rendered audit presses a button by a name the app no longer has (docs/operations/testing.md).
import { readFileSync } from "node:fs";
import process from "node:process";
import { trackedFiles } from "../../lib/tracked-files.ts";
import { namedButtons, shownWords, type SourceFile, unknownNames } from "./audit-words-policy.ts";

const files = trackedFiles();
const read = (path: string): SourceFile => ({ path, text: readFileSync(path, "utf8") });
const words = shownWords(files.filter((file) => /^src\/.*\.tsx?$/.test(file) && !file.includes(".test.")).map(read));

const problems: string[] = [];
let checked = 0;
for (const file of files.filter((path) => /^scripts\/(?:audit|docs)\/.*\.ts$/.test(path)).map(read)) {
  const buttons = namedButtons(file);
  checked += buttons.length;
  for (const { line, name } of buttons)
    if (unknownNames([name], words).length > 0)
      problems.push(`${file.path}:${String(line)}: no source of the app shows "${name.replaceAll("\u0000", "...")}"`);
}
if (problems.length > 0) {
  console.error(`Audit words check failed: a button these scripts press has other words now.\n${problems.join("\n")}`);
  process.exit(1);
}
console.log(`Audit words check passed: the app still shows all ${String(checked)} button names the audits use.`);
