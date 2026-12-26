import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const RUNNER = resolve("scripts/verify/project/side-by-side.ts");
const folders: string[] = [];
afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true });
});

interface Result {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/** Runs the real runner on a package of its own that holds only the scripts given. */
function run(scripts: Readonly<Record<string, string>>, names: readonly string[], nodeOptions: string[] = []): Result {
  const folder = mkdtempSync(join(tmpdir(), "foliodash-side-by-side-"));
  folders.push(folder);
  writeFileSync(join(folder, "package.json"), JSON.stringify({ scripts }));
  return spawnSync(process.execPath, [...nodeOptions, RUNNER, ...names], { cwd: folder, encoding: "utf8" });
}

describe("checks run side by side", () => {
  it("passes when every check passes, and prints each output in the order given", () => {
    const result = run({ slow: "sleep 0.3; echo slow output", quick: "echo quick output" }, ["slow", "quick"]);
    expect(result.status).toBe(0);
    expect(result.stdout).toMatch(/> slow\nslow output\n[^]*> quick\nquick output\n[^]*All 2 checks passed/u);
  });

  it("fails when one check fails, still runs the others to their end, and prints every failure whole", () => {
    const result = run(
      {
        first: "echo first reason; echo first detail >&2; exit 3",
        second: "sleep 0.3; echo second reason; exit 1",
        ok: "echo fine",
      },
      ["first", "second", "ok"],
    );
    expect(result.status).toBe(1);
    for (const text of ["first reason", "first detail", "second reason", "fine"]) expect(result.stdout).toContain(text);
    expect(result.stderr).toContain("2 of 3 checks failed");
    expect(result.stderr).toContain("first: exit code 3");
    expect(result.stderr).toContain("second: exit code 1");
  });

  it.each([
    ["is killed", { check: "kill -9 $$" }, /check: killed by SIGKILL/u],
    ["runs a program that is killed", { check: "node -e 'process.kill(process.pid, 9)'; exit $?" }, /exit code 137/u],
    ["names a program that is not installed", { check: "foliodash-no-such-program" }, /check: exit code 127/u],
    ["is not in package.json", { other: "echo fine" }, /check: package.json has no such script/u],
  ])("fails when a check %s", (_, scripts, reason) => {
    const result = run({ ok: "echo fine", ...scripts }, ["ok", "check"]);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(reason);
  });

  it("fails when a check cannot be started at all", () => {
    // An environment larger than any system accepts, set once the runner itself is running.
    const fill = "data:text/javascript,process.env.FILL='x'.repeat(2**24)";
    const result = run({ check: "echo fine" }, ["check"], ["--import", fill]);
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/check: could not start: /u);
  });

  it("runs the scripts of a listed script that only starts others, each once", () => {
    const group = "node scripts/verify/project/side-by-side.ts a b";
    const result = run({ group, a: "echo from a", b: "echo from b; exit 1", c: "echo from c" }, ["group", "c"]);
    expect(result.status).toBe(1);
    expect(result.stdout.match(/from [abc]/gu)).toEqual(["from a", "from b", "from c"]);
    expect(result.stderr).toContain("1 of 3 checks failed");
  });

  it("fails when nothing is named", () => {
    expect(run({}, []).status).not.toBe(0);
  });
});
