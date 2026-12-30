// One CPU budget for every heavy run on a developer's machine, whichever session or worktree starts it. Several runs work
// at the same time and take fewer cores while others work, so together they never fill the machine: a full one makes
// browsers miss their time limits, and a check then fails with nothing wrong in the app. In CI a job has its own machine,
// so there is no budget there.
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { availableParallelism, cpus, loadavg, userInfo } from "node:os";
import { basename, join } from "node:path";
import process from "node:process";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";

/** Cores never given to a run: for the editor, the open apps and macOS, which scans the browsers that tests start. */
const LEFT_FREE = 2;
/** Set for everything a run starts, so a part of a run never asks again and waits for its own parent. */
const HELD = "FOLIODASH_CORES";
const ASK_AGAIN = 500;
/** How long a run waits for a machine kept busy by other programs, before it starts anyway with as little as it can. */
const LONGEST_WAIT = 3 * 60_000;
/** Far longer than any check takes. A browser that stopped answering would otherwise keep its session waiting for ever. */
const LONGEST_RUN = 15 * 60_000;
/** Work waiting per core from which a time limit says more about the machine than about the app. */
const OVERLOADED = 2;

export interface Need {
  /** What to take when it is free. */
  readonly most: number;
  /** What to wait for. */
  readonly least: number;
}

/** An audit that drives one browser: the page and the program that asks it. */
export const ONE_BROWSER: Need = { most: 2, least: 2 };
/** A test suite, which works with as many as it gets. Even at its most it leaves room for another session's run. */
export const SUITE: Need = { most: 6, least: 2 };

export interface Holder {
  readonly pid: number;
  readonly cores: number;
  readonly name: string;
}

export const budgetOf = (cores: number): number => Math.max(1, cores - LEFT_FREE);

/** How many cores a run gets beside the ones held now. Zero means it waits. */
export function share(budget: number, held: number, { most, least }: Need): number {
  const free = budget - held;
  return free >= Math.min(least, budget) ? Math.min(most, free) : 0;
}

/** The same share, but no more than other programs leave idle: they ask for nothing, and may keep every core busy. */
export function shareBeside(idle: number, need: Need): Need | null {
  const usable = Math.floor(idle);
  return usable < need.least ? null : { most: Math.min(need.most, usable), least: need.least };
}

/** How many cores did nothing over the last moment. */
async function idleCores(): Promise<number> {
  const read = (): { idle: number; all: number } => {
    const times = cpus().map((core) => core.times);
    const idle = times.reduce((sum, time) => sum + time.idle, 0);
    return { idle, all: times.reduce((sum, time) => sum + time.user + time.nice + time.sys + time.irq, idle) };
  };
  const before = read();
  await delay(ASK_AGAIN);
  const after = read();
  const passed = after.all - before.all;
  return passed <= 0 ? 0 : ((after.idle - before.idle) / passed) * cpus().length;
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

/** The runs that hold cores, in a file all of them share. SQLite lets one process at a time change it, and undoes a half-made change. */
export class SharedBudget {
  readonly #file: DatabaseSync;
  readonly #budget: number;

  constructor(folder: string, budget: number) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    this.#file = new DatabaseSync(join(folder, "holders.sqlite"), { timeout: 10_000 });
    this.#file.exec(
      "CREATE TABLE IF NOT EXISTS holders (pid INTEGER PRIMARY KEY, cores INTEGER, name TEXT, since INTEGER)",
    );
    this.#budget = budget;
  }

  /** The runs still working. One that ended in any way, killed or crashed, holds nothing. */
  holders(): Holder[] {
    const rows = this.#file.prepare("SELECT pid, cores, name, since FROM holders").all();
    return rows
      .map(({ pid, cores, name, since }) => ({
        pid: Number(pid),
        cores: Number(cores),
        name: String(name),
        since: Number(since),
      }))
      .filter(({ pid, since }) => {
        // Past the longest run, the number belongs to another program that was given it since.
        if (Date.now() - since < 2 * LONGEST_RUN && isRunning(pid)) return true;
        this.#file.prepare("DELETE FROM holders WHERE pid = ?").run(pid);
        return false;
      });
  }

  /** Takes a share for a process, or nothing and says zero. */
  take(pid: number, name: string, need: Need): number {
    this.#file.exec("BEGIN IMMEDIATE");
    try {
      const held = this.holders().reduce((sum, holder) => sum + holder.cores, 0);
      const cores = share(this.#budget, held, need);
      if (cores > 0)
        this.#file.prepare("INSERT OR REPLACE INTO holders VALUES (?, ?, ?, ?)").run(pid, cores, name, Date.now());
      this.#file.exec("COMMIT");
      return cores;
    } catch (error) {
      this.#file.exec("ROLLBACK");
      throw error;
    }
  }

  close(): void {
    this.#file.close();
  }
}

/** What a failed run adds to its report when the machine had far more to do than it can. */
export function overloadNote(load: number, cores: number): string | null {
  if (load < cores * OVERLOADED) return null;
  return `The machine was overloaded: ${load.toFixed(0)} tasks for ${String(cores)} cores. This is still a failure, but it may be a time limit and not a bug. Run this check once more by itself before looking for a cause.`;
}

/** Ends a run that hangs, with what it started, and says so if a run fails on a machine that is too busy. */
function watch(name: string, longest: number): void {
  setTimeout(() => {
    console.error(`${name} was stopped after ${String(longest / 60_000)} minutes: something in it no longer answers.`);
    try {
      execFileSync("pkill", ["-P", String(process.pid)]);
    } catch {
      // It had started nothing that still runs.
    }
    process.exit(1);
  }, longest).unref();
  process.on("exit", (code) => {
    const note = code === 0 ? null : overloadNote(loadavg()[0] ?? 0, availableParallelism());
    if (note !== null) console.error(note);
  });
}

/**
 * Takes this process's share of the machine until it ends, waiting while less than `least` is free, and says how many
 * cores it got. Undefined means no budget applies: in CI, and in Stryker's workers, which Stryker counts itself.
 */
export async function takeCores(need: Need, longest = LONGEST_RUN): Promise<number | undefined> {
  if (process.env["CI"] !== undefined || process.env["STRYKER_MUTATOR_WORKER"] !== undefined) return undefined;
  const held = process.env[HELD];
  if (held !== undefined) return Number(held);
  const name = [basename(process.argv[1] ?? "node"), ...process.argv.slice(2)].join(" ").slice(0, 80);
  // Not the system's temporary folder, which differs between sessions.
  const budget = new SharedBudget(`/tmp/foliodash-cpu-${String(userInfo().uid)}`, budgetOf(availableParallelism()));
  try {
    const asked = Date.now();
    let cores = 0;
    let told = false;
    while (cores === 0) {
      const patient = Date.now() - asked < LONGEST_WAIT;
      const beside = shareBeside(await idleCores(), need) ?? (patient ? null : { most: need.least, least: need.least });
      if (beside !== null) cores = budget.take(process.pid, name, beside);
      if (cores > 0 || told) continue;
      told = true;
      const others = budget.holders().map((holder) => `${holder.name} (${String(holder.cores)})`);
      console.log(
        `${name} starts when ${String(need.least)} cores are free. Working now: ${others.length === 0 ? "other programs" : others.join(", ")}.`,
      );
    }
    process.env[HELD] = String(cores);
    watch(name, longest);
    return cores;
  } finally {
    budget.close();
  }
}
