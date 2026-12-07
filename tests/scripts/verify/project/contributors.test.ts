import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const checker = fileURLToPath(new URL("../../../../scripts/verify/project/contributors.ts", import.meta.url));

function audit(author: string, email: string, message: string): ReturnType<typeof spawnSync> {
  const directory = mkdtempSync(join(tmpdir(), "foliodash-attribution-"));
  try {
    execFileSync("git", ["init", "--quiet", directory]);
    execFileSync("git", ["-C", directory, "commit", "--quiet", "--allow-empty", "-m", message], {
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: author,
        GIT_AUTHOR_EMAIL: email,
        GIT_COMMITTER_NAME: "ADR",
        GIT_COMMITTER_EMAIL: "97815338+AlbiDR@users.noreply.github.com",
      },
    });
    return spawnSync(process.execPath, [checker], { cwd: directory, encoding: "utf8" });
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

it("approved human authors pass and new bot-authored commits still fail", () => {
  expect(audit("ADR", "97815338+AlbiDR@users.noreply.github.com", "human change").status).toBe(0);
  const result = audit("github-actions[bot]", "41898282+github-actions[bot]@users.noreply.github.com", "bot change");
  expect(result.status).toBe(1);
  expect(String(result.stderr)).toMatch(/author metadata identifies automation/);
});

it("unapproved co-authors remain rejected", () => {
  const result = audit(
    "ADR",
    "97815338+AlbiDR@users.noreply.github.com",
    "change\n\nCo-authored-by: Bot <bot@example.com>",
  );
  expect(result.status).toBe(1);
  expect(String(result.stderr)).toMatch(/co-author metadata identifies automation/);
});
