import { readFileSync } from "node:fs";
import process from "node:process";
import { architectureProblems, pathProblems } from "./repository-policy.ts";
import { trackedFiles } from "../../lib/tracked-files.ts";

const files = trackedFiles();
const sources = files
  .filter((file) => /\.(?:tsx?|css)$/.test(file))
  .map((file) => ({ file, text: readFileSync(file, "utf8") }));
const problems = [...pathProblems(files), ...architectureProblems(sources)];
if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`Repository policy passed: ${String(files.length)} paths; dependency directions and cycles checked.`);
