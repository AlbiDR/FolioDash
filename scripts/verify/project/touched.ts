// Checks only what a change touches, for use while it is being made:
//   npm run verify:touched            against the last commit
//   npm run verify:touched -- --list  only says what would run
// The source checks, the tests that reach a changed file and the rendered journeys of the changed parts. It comes
// before a push to beta; `npm run verify` and `npm run audit:rendered` run in full, once, alongside it.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";
import { atMost, runCommand } from "../../lib/run-command.ts";
import { checksFor } from "./touched-policy.ts";

const git = (...args: string[]): string[] =>
  execFileSync("git", args, { encoding: "utf8" })
    .split("\0")
    .filter((file) => file !== "");
const changed = [
  ...git("diff", "--name-only", "-z", "HEAD"),
  ...git("ls-files", "--others", "--exclude-standard", "-z"),
];
const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as { scripts: Record<string, string> };
const { checks, build, notes } = checksFor(changed, scripts);

/** The tests that import a changed file, at any distance. None is a pass, because a change may have no test to run. */
const RELATED = "--changed --passWithNoTests";
const first = [
  "npm run verify:source",
  `vitest run --config config/vitest.config.ts ${RELATED}`,
  `vitest run --config config/vitest.browser.config.ts --project chromium ${RELATED}`,
];
const rendered = checks.map(
  ([script, ...args]) => `npm run ${script}${args.length > 0 ? ` -- ${args.join(" ")}` : ""}`,
);
const failed: string[] = [];

async function run(commands: readonly string[], atOnce: number): Promise<void> {
  await atMost(atOnce, commands, async (command) => {
    const began = performance.now();
    const { output, failure } = await runCommand(command);
    const seconds = `${((performance.now() - began) / 1000).toFixed(0)} s`;
    // What passed needs no reading.
    console.log(
      failure === null ? `> passed in ${seconds}: ${command}` : `${output}\n> FAILED (${failure}): ${command}`,
    );
    if (failure !== null) failed.push(command);
  });
}

console.log(`${String(changed.length)} changed files.`);
if (changed.length === 0) process.exit(0);
if (process.argv.includes("--list"))
  console.log([...first, ...(build ? ["npm run build"] : []), ...rendered].join("\n"));
else {
  // The source checks use every core by themselves, so the tests follow them.
  await run(first.slice(0, 1), 1);
  await run(first.slice(1), 2);
  if (build) await run(["npm run build"], 1);
  if (failed.length === 0) await run(rendered, 4);
  else if (rendered.length > 0) console.log("The rendered journeys wait until the checks above pass.");
}
for (const note of notes) console.log(note);
if (failed.length > 0) {
  console.error(`Failed:\n${failed.join("\n")}`);
  process.exitCode = 1;
}
