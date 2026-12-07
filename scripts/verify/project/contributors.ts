// Rejects any commit whose author or co-author is not an approved human, whose author, committer or co-author metadata
// identifies an AI system or automation, or whose message credits a tool with writing it (attribution-policy.ts).
//   node scripts/verify/project/contributors.ts                    every commit of every ref, as verify runs it
//   node scripts/verify/project/contributors.ts --range <revisions>  the commits a push sends, as the pre-push hook runs it
// Dependency-free: Node built-ins only, so it runs before any tooling decision (FD-008).

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";
import { URL } from "node:url";
import { allowedIdentities, attributionProblems } from "./attribution-policy.ts";

const allowed = allowedIdentities(
  readFileSync(new URL("../../../.github/allowed-contributors.json", import.meta.url), "utf8"),
);

const [mode, ...revisions] = process.argv.slice(2);
if (mode !== undefined && (mode !== "--range" || revisions.length === 0)) {
  console.error("Usage: node scripts/verify/project/contributors.ts [--range <revisions>]");
  process.exit(2);
}

const log = execFileSync(
  "git",
  [
    "log",
    ...(mode === "--range" ? revisions : ["--all"]),
    "--format=%H%x00%P%x00%an%x00%ae%x00%cn%x00%ce%x00%B%x00%x1e",
  ],
  { encoding: "utf8" },
);

const violations: string[] = [];
for (const record of log.split("\u001e")) {
  const normalized = record.replace(/^\s+|\s+$/gu, "");
  if (normalized.length === 0) continue;
  const [sha, parents = "", authorName, authorEmail, committerName, committerEmail, ...messageParts] =
    normalized.split("\u0000");
  if (!sha || !authorName || !authorEmail || !committerName || !committerEmail) {
    violations.push("Unable to parse a commit attribution record.");
    continue;
  }
  violations.push(
    ...attributionProblems(
      { sha, parents, authorName, authorEmail, committerName, committerEmail, message: messageParts.join("\u0000") },
      allowed,
    ),
  );
}

if (violations.length > 0) {
  process.stderr.write(
    `Contributor attribution policy failed:\n${violations.map((entry) => `- ${entry}`).join("\n")}\n`,
  );
  if (mode === "--range")
    process.stderr.write(
      "Nothing was pushed. Reword each commit named above (git commit --amend for the last one, git rebase for older ones) and push again.\n",
    );
  process.exitCode = 1;
} else {
  process.stdout.write("Contributor attribution policy passed: contributors and GitHub merge commits checked.\n");
}
