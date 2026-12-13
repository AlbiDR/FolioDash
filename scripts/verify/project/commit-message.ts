// Checks commit subjects against the convention (docs/architecture/cleanstack.md STD-4).
//   node scripts/verify/project/commit-message.ts <message-file>   what a commit-msg hook passes; it first takes out
//                                                                  every credit the attribution policy refuses
//   node scripts/verify/project/commit-message.ts --range <range>  every commit in a range such as origin/stable..HEAD
// Early history is not rewritten, so a range is checked only when asked for.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import process from "node:process";
import { URL } from "node:url";
import { allowedIdentities, withoutUnapprovedCredit } from "./attribution-policy.ts";
import { subjectProblem } from "./commit-message-policy.ts";

const [first, second] = process.argv.slice(2);
const failures: string[] = [];

if (first === "--range" && second !== undefined) {
  const log = execFileSync("git", ["log", "--format=%h%x09%s", second], { encoding: "utf8" });
  for (const line of log.split("\n").filter(Boolean)) {
    const [hash = "", subject = ""] = line.split("\t");
    const problem = subjectProblem(subject);
    if (problem !== null) failures.push(`${hash} ${subject}: ${problem}`);
  }
} else if (first !== undefined && first !== "--range") {
  // A co-author who is not an approved human, or a line crediting a tool, is taken out before the commit is made, so
  // it never reaches the history (attribution-policy.ts).
  const allowed = allowedIdentities(
    readFileSync(new URL("../../../.github/allowed-contributors.json", import.meta.url), "utf8"),
  );
  const { message, removed } = withoutUnapprovedCredit(readFileSync(first, "utf8"), allowed);
  if (removed.length > 0) {
    writeFileSync(first, message);
    console.error(`Removed from the commit message, as only approved humans are credited:\n${removed.join("\n")}`);
  }
  const problem = subjectProblem(message);
  if (problem !== null) failures.push(problem);
} else {
  console.error("Usage: node scripts/verify/project/commit-message.ts <message-file> | --range <range>");
  process.exit(2);
}

if (failures.length > 0) {
  console.error(`Commit subject does not follow the convention (cleanstack.md STD-4):\n${failures.join("\n")}`);
  process.exit(1);
}
console.log("Commit subjects follow the convention.");
