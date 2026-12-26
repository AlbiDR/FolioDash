// Runs several package scripts at the same time and fails when any of them does.
//   node scripts/verify/project/side-by-side.ts <script> [<script> ...]
// Only for checks that read the source and depend on none of the others: `npm run verify:source` lists them. Every
// script runs to its end, so one run shows every failure and not only the first. A line says when a script starts and
// its whole output follows when it ends, so a script that hangs is the one that started and never reported.

import { spawn } from "node:child_process";
import { closeSync, fstatSync, mkdtempSync, openSync, readFileSync, readSync, rmSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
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
 * A file for one script's output that has no name any more, so nothing is left behind however the run ends. A pipe would
 * lose the end of a long message on a Mac when the script calls `process.exit` right after it.
 */
function openOutput(): number {
  const folder = mkdtempSync(join(tmpdir(), "foliodash-check-"));
  try {
    return openSync(join(folder, "output"), "w+");
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Everything written to the file, read from its start wherever the script stopped writing. */
function readOutput(file: number): string {
  const bytes = Buffer.alloc(fstatSync(file).size);
  readSync(file, bytes, 0, bytes.length, 0);
  return bytes.toString("utf8").trimEnd();
}

/** The scripts running now. Each leads a process group of its own, so everything it started can be ended with it. */
const running = new Set<number>();
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const)
  process.once(signal, () => {
    for (const group of running) {
      try {
        // Always this signal: a shell makes the programs it starts in the background ignore an interrupt.
        process.kill(-group, "SIGTERM");
      } catch {
        // It ended by itself a moment ago.
      }
    }
    process.kill(process.pid, signal);
  });

/**
 * Runs a package script's command in a shell with the installed tools on the path, as npm does but without npm's own
 * start-up. `node --run` would read better, but it reports success for a command that was killed (Node 26.13.0).
 */
function runScript(script: string, command: string | undefined): Promise<Outcome> {
  return new Promise((resolve) => {
    if (command === undefined) {
      resolve({ script, output: "", failure: "package.json has no such script" });
      return;
    }
    const file = openOutput();
    const end = (failure: string | null): void => {
      resolve({ script, output: readOutput(file), failure });
      closeSync(file);
    };
    const path = [join(process.cwd(), "node_modules", ".bin"), process.env["PATH"] ?? ""].join(delimiter);
    const notStarted = (error: unknown): void => {
      end(`could not start: ${error instanceof Error ? error.message : String(error)}`);
    };
    try {
      const child = spawn(command, {
        shell: true,
        detached: true,
        stdio: ["ignore", file, file],
        env: { ...process.env, PATH: path },
      });
      const { pid } = child;
      if (pid !== undefined) running.add(pid);
      child.on("error", notStarted);
      child.on("exit", (code, signal) => {
        if (pid !== undefined) running.delete(pid);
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

function report({ script, output, failure }: Outcome): void {
  const result = failure === null ? "passed" : `FAILED (${failure})`;
  console.log(`> ${script} ${result}\n${output === "" ? "" : `${output}\n`}`);
}

const waiting = [...queue.entries()];
await Promise.all(
  Array.from({ length: limit }, async () => {
    for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) {
      const [place, script] = next;
      console.log(`> ${script} started`);
      const outcome = await runScript(script, scripts[script]);
      outcomes[place] = outcome;
      report(outcome);
    }
  }),
);

const failed = outcomes.filter(({ failure }) => failure !== null);
if (failed.length > 0) {
  console.error(`${String(failed.length)} of ${String(queue.length)} checks failed:`);
  for (const { script, failure } of failed) console.error(`  ${script}: ${String(failure)}`);
  process.exitCode = 1;
} else console.log(`All ${String(queue.length)} checks passed.`);
