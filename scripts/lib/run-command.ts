// Runs a shell command with its whole output kept, so several can run at once and still report one after another.
import { spawn } from "node:child_process";
import { closeSync, fstatSync, mkdtempSync, openSync, readSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import process from "node:process";

export interface CommandOutcome {
  readonly output: string;
  /** Null when the command passed, or else what happened, such as "exit code 1". */
  readonly failure: string | null;
}

/**
 * A file for one command's output that has no name any more, so nothing is left behind however the run ends. A pipe would
 * lose the end of a long message on a Mac when the command calls `process.exit` right after it.
 */
function openOutput(): number {
  const folder = mkdtempSync(join(tmpdir(), "foliodash-check-"));
  try {
    return openSync(join(folder, "output"), "w+");
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** Everything written to the file, read from its start wherever the command stopped writing. */
function readOutput(file: number): string {
  const bytes = Buffer.alloc(fstatSync(file).size);
  readSync(file, bytes, 0, bytes.length, 0);
  return bytes.toString("utf8").trimEnd();
}

/** The commands running now. Each leads a process group of its own, so everything it started can be ended with it. */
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
 * Runs a command in a shell with the installed tools on the path, as npm does but without npm's own start-up.
 * `node --run` would read better, but it reports success for a command that was killed (Node 26.13.0).
 */
export function runCommand(command: string): Promise<CommandOutcome> {
  return new Promise((resolve) => {
    const file = openOutput();
    const end = (failure: string | null): void => {
      resolve({ output: readOutput(file), failure });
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

/** Does `work` for every item, at most `limit` at the same time, starting them in order. */
export async function atMost<Item>(
  limit: number,
  items: readonly Item[],
  work: (item: Item, place: number) => Promise<void>,
): Promise<void> {
  const waiting = [...items.entries()];
  await Promise.all(
    Array.from({ length: limit }, async () => {
      for (let next = waiting.shift(); next !== undefined; next = waiting.shift()) await work(next[1], next[0]);
    }),
  );
}
