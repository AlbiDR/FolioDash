import { describe, expect, expectTypeOf, it } from "vitest";
import {
  CHECK_RESULTS,
  EXPENSE_OUTCOMES,
  RECORD_RESULTS,
  RESTORE_OUTCOMES,
} from "../../../tests/fixtures/saves/outcomes";
import type { CheckResult, RecordResult } from "../import/import-model";
import type { CommitOutcome } from "../ledger/ledger-service";
import type { CheckpointSaveOutcome } from "./checkpoint-model";
import type { ExpenseSaveOutcome } from "./expense-model";
import type { RestoreOutcome } from "./session-model";
import { type UncertainSave, isUncertainSave } from "./uncertain-save";

const CHECKPOINT_OUTCOMES = {
  saved: { status: "saved", message: "" },
  "no-change": { status: "no-change", message: "" },
  refused: { status: "refused", message: "" },
  "not-saved": { status: "not-saved", message: "" },
  unknown: { status: "unknown", message: "" },
} as const satisfies Record<CheckpointSaveOutcome["status"], CheckpointSaveOutcome>;

/** The statuses of `outcomes` that must be checked before anything is sent again. */
function uncertainIn(outcomes: Readonly<Record<string, Parameters<typeof isUncertainSave>[0]>>): string[] {
  return Object.entries(outcomes).flatMap(([status, outcome]) => (isUncertainSave(outcome) ? [status] : []));
}

describe("which answers must be checked before saving again", () => {
  it("a portfolio save: lost, or saved without being read back", () => {
    expect(uncertainIn(RECORD_RESULTS)).toEqual(["saved-not-reloaded", "unknown"]);
  });
  it("a check of one: still unreadable, or saved without being read back", () => {
    expect(uncertainIn(CHECK_RESULTS)).toEqual(["saved-not-reloaded", "cannot-tell"]);
  });
  it("an expense save or restore: only a lost one, since a conflict was read back", () => {
    expect(uncertainIn(EXPENSE_OUTCOMES)).toEqual(["unknown"]);
  });
  it("a checkpoint save: only a lost one", () => {
    expect(uncertainIn(CHECKPOINT_OUTCOMES)).toEqual(["unknown"]);
  });
  it("a restore from this device: only a lost one", () => {
    expect(uncertainIn(RESTORE_OUTCOMES)).toEqual(["unknown"]);
  });
  it("an answer outside the types is never taken as safe", () => {
    expect(isUncertainSave({ status: "synthetic-new-status" } as unknown as RecordResult)).toBe(true);
  });
});

describe("what the compiler refuses", () => {
  it("keeps the two kinds of uncertain save apart after the test", () => {
    expectTypeOf<UncertainSave<RecordResult>["status"]>().toEqualTypeOf<"unknown" | "saved-not-reloaded">();
    expectTypeOf<UncertainSave<CheckResult>["status"]>().toEqualTypeOf<"cannot-tell" | "saved-not-reloaded">();
    expectTypeOf<UncertainSave<ExpenseSaveOutcome>["status"]>().toEqualTypeOf<"unknown">();
    expectTypeOf<UncertainSave<CheckpointSaveOutcome>["status"]>().toEqualTypeOf<"unknown">();
    expectTypeOf<UncertainSave<RestoreOutcome>["status"]>().toEqualTypeOf<"unknown">();
  });
  it("takes only a whole answer of a known union", () => {
    const refused = (
      bare: "unknown",
      loose: { readonly status: string; readonly message: string },
      added: RecordResult | { readonly status: "synthetic-new-status" },
      service: CommitOutcome,
      log: { readonly status: "confirmed" | "not-written" | "unknown" },
    ): boolean[] => [
      // @ts-expect-error a bare status says nothing about which union it came from
      isUncertainSave(bare),
      // @ts-expect-error a status that is any string could be a word nobody has judged
      isUncertainSave(loose),
      // @ts-expect-error a status that was never given its standing must not count as safe
      isUncertainSave(added),
      // @ts-expect-error the ledger service has its own "unknown", which the session turns into a RecordResult
      isUncertainSave(service),
      // @ts-expect-error a log write has its own "unknown", which a read-back settles before any screen hears of it
      isUncertainSave(log),
    ];
    expect(refused).toBeTypeOf("function");
  });
});
