import type { CheckResult, RecordResult } from "../import/import-model";
import type { CheckpointSaveOutcome } from "./checkpoint-model";
import type { ExpenseSaveOutcome } from "./expense-model";
import type { RestoreOutcome } from "./session-model";

/** Every answer that a write to the person's spreadsheet, or a check of one, can give. */
type SaveAnswer = RecordResult | CheckResult | ExpenseSaveOutcome | CheckpointSaveOutcome | RestoreOutcome;

/**
 * `settled`: the answer says what the spreadsheet holds. `check-first`: the write may have landed, or did land and
 * cannot be shown, so sending it again could record the same money twice.
 */
type Standing<T extends SaveAnswer> = Readonly<Record<T["status"], "settled" | "check-first">>;

// One table for each union, so a new status must be given its standing here before anything compiles, even when its word
// is already used by another union.
const RECORD = {
  recorded: "settled",
  "saved-not-reloaded": "check-first",
  "not-saved": "settled",
  stale: "settled",
  rejected: "settled",
  damaged: "settled",
  unknown: "check-first",
} as const satisfies Standing<RecordResult>;

const CHECK = {
  recorded: "settled",
  "saved-not-reloaded": "check-first",
  "not-recorded": "settled",
  "cannot-tell": "check-first",
} as const satisfies Standing<CheckResult>;

const EXPENSE = {
  saved: "settled",
  // Written or not, every version of the day was read back, and a save against the old version is refused.
  conflict: "settled",
  "not-saved": "settled",
  unknown: "check-first",
} as const satisfies Standing<ExpenseSaveOutcome>;

const CHECKPOINT = {
  saved: "settled",
  "no-change": "settled",
  refused: "settled",
  "not-saved": "settled",
  unknown: "check-first",
} as const satisfies Standing<CheckpointSaveOutcome>;

const RESTORE = {
  restored: "settled",
  "sign-in-failed": "settled",
  "nothing-to-restore": "settled",
  "not-needed": "settled",
  unknown: "check-first",
  failed: "settled",
} as const satisfies Standing<RestoreOutcome>;

/** The tables as one. The type is their intersection, so a word that two unions judged differently does not compile. */
const STANDING: typeof RECORD & typeof CHECK & typeof EXPENSE & typeof CHECKPOINT & typeof RESTORE = {
  ...RECORD,
  ...CHECK,
  ...EXPENSE,
  ...CHECKPOINT,
  ...RESTORE,
};

type UncertainStatus = {
  [S in keyof typeof STANDING]: (typeof STANDING)[S] extends "check-first" ? S : never;
}[keyof typeof STANDING];

/** The answers of `T` that must be checked. Each keeps its own status, so "may have saved" is never lost in "did save". */
export type UncertainSave<T extends SaveAnswer> = Extract<T, { readonly status: UncertainStatus }>;

/**
 * Whether a save must not be sent again until the spreadsheet has been checked. It takes the whole answer, never a bare
 * status, because the same word means something else in other unions. An answer it does not know counts as uncertain.
 *
 * @catalogue Behaviour
 * @instead treating an unknown save as failed, or retrying it
 */
export function isUncertainSave<T extends SaveAnswer>(answer: T): answer is UncertainSave<T> {
  return STANDING[answer.status] !== "settled";
}
