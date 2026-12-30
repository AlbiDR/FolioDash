// Runs several package scripts at the same time and fails when any of them does.
//   node scripts/verify/project/side-by-side.ts <script> [<script> ...]
// Only for checks that read the source and depend on none of the others: `npm run verify:source` lists them. Every
// script runs to its end, so one run shows every failure and not only the first. A line says when a script starts and
// its whole output follows when it ends, so a script that hangs is the one that started and never reported.

import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import process from "node:process";
import { SUITE, takeCores } from "../../lib/machine/cpu-budget.ts";
import { atMost, type CommandOutcome, runCommand } from "../../lib/run-command.ts";

const SELF = "node scripts/verify/project/side-by-side.ts ";

interface Outcome extends CommandOutcome {
  readonly script: string;
}

/** A listed script that only runs others side by side is replaced by them, so there is one queue and one limit. */
function expand(names: readonly string[], scripts: Readonly<Record<string, string>>): string[] {
  return names.flatMap((name) => {
    const command = scripts[name] ?? "";
    return command.startsWith(SELF) ? expand(command.slice(SELF.length).split(/\s+/), scripts) : [name];
  });
}

const manifest = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
const scripts = manifest.scripts ?? {};
const queue = expand(process.argv.slice(2), scripts);
if (queue.length === 0) throw new Error("Name at least one package script to run.");

// One core is left for the rest of the machine. Above six at once nothing was gained on an 11-core Mac, because the
// compiler and the linter use several cores themselves.
const limit = (await takeCores(SUITE)) ?? Math.max(1, Math.min(6, availableParallelism() - 1));
const outcomes: Outcome[] = [];

function report({ script, output, failure }: Outcome): void {
  const result = failure === null ? "passed" : `FAILED (${failure})`;
  console.log(`> ${script} ${result}\n${output === "" ? "" : `${output}\n`}`);
}

await atMost(limit, queue, async (script, place) => {
  console.log(`> ${script} started`);
  const command = scripts[script];
  const outcome: Outcome =
    command === undefined
      ? { script, output: "", failure: "package.json has no such script" }
      : { script, ...(await runCommand(command)) };
  outcomes[place] = outcome;
  report(outcome);
});

const failed = outcomes.filter(({ failure }) => failure !== null);
if (failed.length > 0) {
  console.error(`${String(failed.length)} of ${String(queue.length)} checks failed:`);
  for (const { script, failure } of failed) console.error(`  ${script}: ${String(failure)}`);
  process.exitCode = 1;
} else console.log(`All ${String(queue.length)} checks passed.`);
