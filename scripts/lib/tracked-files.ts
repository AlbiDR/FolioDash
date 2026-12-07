import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

/**
 * Every file Git would commit: tracked files plus new files that are not ignored, so a local check also sees unstaged
 * additions. A file deleted from disk but not yet from Git is left out.
 */
export function trackedFiles(): string[] {
  const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  }).split("\0");
  return [...new Set(listed)].filter((file) => file !== "" && existsSync(file));
}
