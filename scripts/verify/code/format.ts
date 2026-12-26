// Runs the pinned Prettier with a memory of the files it has already found well formatted.
//   node scripts/verify/code/format.ts --config config/prettier.json --check|--write <pattern> [<pattern> ...]
// Prettier's own cache can remember a wrong file as good: it reads a file, formats that text, then reads the file again
// to note what it approved, so a save in between is approved unseen; and it keeps the approval of a file that no
// longer parses. So each run works on a copy, and the copy replaces the memory only after the checks below.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const FOLDER = "node_modules/.cache/prettier";
const MEMORY = join(FOLDER, "checked-files.json");
const PRETTIER = fileURLToPath(new URL("../../../node_modules/prettier/bin/prettier.cjs", import.meta.url));

function readOrNull(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

/** When the file system last recorded a change to a path. Unlike the modification date, no program can set it back. */
const changedAt = (path: string): bigint | null =>
  statSync(path, { bigint: true, throwIfNoEntry: false })?.ctimeNs ?? null;

/**
 * Prettier's cache without the files changed since `start`, or null when it is not in the form expected: a flat list
 * whose first item gives the places of the entries, each of which gives the places of its path and its details.
 */
function withoutFilesChangedSince(start: bigint, cache: string): string | null {
  try {
    const [entries, ...rest] = JSON.parse(cache) as [string[], ...unknown[]];
    const at = (place: string): unknown => rest[Number(place) - 1];
    const kept = entries.filter((place) => {
      const path = at((at(place) as { key: string }).key);
      if (typeof path !== "string") throw new TypeError("An entry of the cache has no path.");
      const changed = changedAt(resolve(path));
      return changed !== null && changed < start;
    });
    return JSON.stringify([kept, ...rest]);
  } catch {
    return null;
  }
}

mkdirSync(FOLDER, { recursive: true });
const own = mkdtempSync(join(FOLDER, "run-"));
try {
  // Taken from the file system and not from the clock, so that it compares exactly with the files' own times.
  const start = changedAt(own) ?? 0n;
  const copy = join(own, "cache.json");
  const known = withoutFilesChangedSince(start, readOrNull(MEMORY) ?? "");
  if (known !== null) writeFileSync(copy, known);
  const cacheOptions = ["--cache", "--cache-strategy", "content", "--cache-location", copy];
  const { status, error } = spawnSync(process.execPath, [PRETTIER, ...cacheOptions, ...process.argv.slice(2)], {
    stdio: "inherit",
  });
  if (error !== undefined) throw error;
  process.exitCode = status ?? 1;
  // Any other status means that a file could not be read or parsed, or that the run was cut short.
  if (status === 0 || status === 1) {
    const checked = withoutFilesChangedSince(start, readOrNull(copy) ?? "");
    if (checked !== null) {
      writeFileSync(copy, checked);
      renameSync(copy, MEMORY);
    }
  }
} finally {
  rmSync(own, { recursive: true, force: true });
}
