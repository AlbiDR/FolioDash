// Runs several package scripts at the same time and fails when any of them does.
//   node scripts/verify/project/side-by-side.ts <script> [<script> ...]
// Only for checks that read the source and depend on none of the others: `npm run verify:source` lists them. Every
// script runs to its end, so one run shows every failure and not only the first, and each output is printed whole.

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { delimiter, join } from "node:path";
import process from "node:process";

const SELF = "node scripts/verify/project/side-by-side.ts ";

interface Outcome {
  readonly script: string;
  readonly output: string;
  /** Null when the script passed, or else what happened, such as "exit code 1". */
  readonly failure: string | null;
}

/** A listed script that only runs others side by side is replaced by them, so there is one queue and one limit. */
function expand(names: readonly string[], scripts: Readonly<Record<string, string>>): string[] {
  return names.flatMap((name) => {
    const command = scripts[name] ?? "";
    return command.startsWith(SELF) ? expand(command.slice(SELF.length).split(/\s+/), scripts) : [name];
  });
}

/**
 * Runs a package script's command in a shell with the installed tools on the path, as npm does but without npm's own
 * start-up. `node --run` would read better, but it reports success for a command that was killed (Node 26.13.0).
 */
function runScript(script: string, command: string | undefined): Promise<Outcome> {
  return new Promise((resolve) => {
    const output: Buffer[] = [];
    const end = (failure: string | null): void => {
      resolve({ script, output: Buffer.concat(output).toString("utf8").trimEnd(), failure });
    };
    if (command === undefined) {
      end("package.json has no such script");
      return;
    }
    const path = [join(process.cwd(), "node_modules", ".bin"), process.env["PATH"] ?? ""].join(delimiter);
    const notStarted = (error: unknown): void => {
      end(`could not start: ${error instanceof Error ? error.message : String(error)}`);
    };
    try {
      const child = spawn(command, {
        shell: true,
        stdio: ["ignore", "pipe", "pipe"],
        env: { ...process.env, PATH: path },
      });
      child.stdout.on("data", (chunk: Buffer) => output.push(chunk));
      child.stderr.on("data", (chunk: Buffer) => output.push(chunk));
      child.on("error", notStarted);
      child.on("close", (code, signal) => {
        end(code === 0 ? null : signal === null ? `exit code ${String(code)}` : `killed by ${signal}`);
      });
    } catch (error) {
      notStarted(error);
    }
  });
}

const manifest = JSON.parse(readFileSync("package.json", "utf8")) as { scripts?: Record<string, string> };
const scripts = manifest.scripts ?? {};
const queue = expand(process.argv.slice(2), scripts);
if (queue.length === 0) throw new Error("Name at least one package script to run.");

// One core is left for the rest of the machine. Above six at once nothing was gained on an 11-core Mac, because the
// compiler and the linter use several cores themselves.
const limit = Math.max(1, Math.min(6, availableParallelism() - 1));
const outcomes: Outcome[] = [];
const waiting = [...queue.entries()];
await Promise.all(
  Array.from({ length: limit }, async () => {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift())
      outcomes[next[0]] = await runScript(next[1], scripts[next[1]]);
  }),
);

for (const { script, output, failure } of outcomes)
  console.log(`> ${script}${failure === null ? "" : ` FAILED (${failure})`}\n${output === "" ? "" : `${output}\n`}`);
const failed = outcomes.filter(({ failure }) => failure !== null);
if (failed.length > 0) {
  console.error(`${String(failed.length)} of ${String(queue.length)} checks failed:`);
  for (const { script, failure } of failed) console.error(`  ${script}: ${String(failure)}`);
  process.exitCode = 1;
} else console.log(`All ${String(queue.length)} checks passed.`);
