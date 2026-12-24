// What the phone speed script (phone-speed.ts) makes of its numbers: one figure per action from several rounds, and
// whether it is slower than the saved one. Pure, so the tests run it in Node.

/** One action, once. */
export interface Sample {
  /** What the browser's page and drawing processes ran, in millions of processor instructions. */
  readonly work: number;
  /** Frames that came later than LATE_MS after the one before. */
  readonly late: number;
}
/** One action over all rounds. */
export interface Row {
  readonly work: number;
  /** The distance between the lowest and the highest round, which says how far to trust `work`. */
  readonly spread: number;
  readonly late: number;
}
/** What the numbers were measured on. Numbers of two machines or two browser versions say nothing about the app. */
export interface Machine {
  readonly chip: string;
  readonly system: string;
  readonly engines: Readonly<Record<string, string>>;
}
export interface Baseline {
  readonly machine: Machine;
  readonly revision: string;
  readonly date: string;
  readonly rounds: number;
  readonly rows: Readonly<Record<string, Row>>;
}

/** A frame of a 60 Hz screen lasts 16.7 ms; one that takes half as long again is seen as a stutter. */
export const LATE_MS = 25;
/**
 * More work than this over the saved number is slower: a share for long actions and a fixed part, in millions of
 * instructions, for short ones. The same app measured twice stayed within 2% (docs/operations/testing.md).
 */
export const TOLERANCE = { share: 0.1, instructions: 20 } as const;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const high = sorted[middle] ?? 0;
  return sorted.length % 2 === 1 ? high : ((sorted[middle - 1] ?? high) + high) / 2;
};

export function summarize(samples: readonly Sample[]): Row {
  if (samples.length === 0) throw new Error("An action needs at least one round.");
  const work = samples.map((sample) => sample.work);
  return {
    work: Math.round(median(work)),
    spread: Math.round(Math.max(...work) - Math.min(...work)),
    late: median(samples.map((sample) => sample.late)),
  };
}

/** Why the saved numbers cannot judge this run; empty when they can. */
export function differentMachine(now: Machine, saved: Machine): string[] {
  const reasons: string[] = [];
  if (now.chip !== saved.chip) reasons.push(`the chip is ${now.chip}, the saved numbers come from ${saved.chip}`);
  for (const [engine, version] of Object.entries(now.engines)) {
    const before = saved.engines[engine];
    if (before !== undefined && before !== version)
      reasons.push(`${engine} is ${version}, the saved numbers come from ${before}`);
  }
  return reasons;
}

export interface Comparison {
  readonly action: string;
  readonly now: Row;
  /** Null when the action was never saved, and then it is not judged but reported by `unmatched`. */
  readonly saved: Row | null;
  /** The change in work as a share of the saved number: 0.5 is half as much again. */
  readonly change: number;
  readonly slower: boolean;
}

/** Every action measured now, beside its saved number. */
export function compareSpeed(
  now: Readonly<Record<string, Row>>,
  saved: Readonly<Record<string, Row>>,
): readonly Comparison[] {
  return Object.entries(now).map(([action, row]) => {
    const before = saved[action] ?? null;
    if (before === null) return { action, now: row, saved: null, change: 0, slower: false };
    const allowed = before.work * (1 + TOLERANCE.share) + TOLERANCE.instructions;
    const change = before.work === 0 ? 0 : row.work / before.work - 1;
    return { action, now: row, saved: before, change, slower: row.work > allowed };
  });
}

/** One theme of one engine, as every action's name begins. */
export const passName = (engine: string, scheme: string): string => `${engine}, ${scheme}, `;

/** The saved numbers a run answers for: all of them but those of the engines and themes it was told to leave out. */
export function savedForRun(
  saved: Readonly<Record<string, Row>>,
  leftOut: readonly string[],
): Readonly<Record<string, Row>> {
  return Object.fromEntries(
    Object.entries(saved).filter(([action]) => !leftOut.some((pass) => action.startsWith(pass))),
  );
}

/**
 * Why the comparison is not complete: an action without a saved number, or a saved one that was not measured. Either
 * would let a slower app pass in silence, after a renamed action or a file that holds only part of the numbers.
 */
export function unmatched(now: Readonly<Record<string, Row>>, saved: Readonly<Record<string, Row>>): string[] {
  return [
    ...Object.keys(now)
      .filter((action) => saved[action] === undefined)
      .map((action) => `${action} has no saved number`),
    ...Object.keys(saved)
      .filter((action) => now[action] === undefined)
      .map((action) => `${action} is saved and was not measured`),
  ];
}
