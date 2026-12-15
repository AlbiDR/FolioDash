// One synthetic example of every status a save-like outcome can have. Each table is keyed by its own union, so a status
// added to a union fails type-checking here until the tests say what the screens do with it.
import type { CheckResult, RecordResult, RemoteSave } from "../../../src/applications/import/import-model";
import type { ExpenseSaveOutcome } from "../../../src/applications/session/expense-model";
import type { RestoreOutcome } from "../../../src/applications/session/session-model";
import { EMPTY_LEDGER, type LedgerState } from "../../../src/core/portfolio/ledger";
import { applyImport } from "../../../src/core/statements/import-plan";
import { command, date, euros, fundStatement, syntheticIsin } from "../ledger-builders";

type OneOfEach<T extends { readonly status: string }> = {
  readonly [S in T["status"]]: Extract<T, { readonly status: S }>;
};

export const ISIN = syntheticIsin("FUNDA");
export const statementOf = (value: number) => fundStatement([[ISIN, value]], "Synthetic");

/** A ledger holding one synthetic statement, so the next one only has to say whether money moved. */
export function oneMonth(): LedgerState {
  const opening = command(ISIN, "Start", { openingNetInvested: euros(900) });
  const first = applyImport(EMPTY_LEDGER, statementOf(1000), date("2026-01-31"), [opening], "synthetic-1");
  if (!first.ok) throw new Error("The synthetic first month was refused.");
  return first.state;
}

export const RECORD_RESULTS: OneOfEach<RecordResult> = {
  recorded: { status: "recorded", ledger: EMPTY_LEDGER },
  "saved-not-reloaded": { status: "saved-not-reloaded" },
  "not-saved": { status: "not-saved", message: "Synthetic refusal." },
  stale: { status: "stale" },
  rejected: { status: "rejected", messages: ["Synthetic rule."] },
  damaged: { status: "damaged", message: "Synthetic damage." },
  unknown: { status: "unknown", message: "Synthetic lost answer." },
};

export const CHECK_RESULTS: OneOfEach<CheckResult> = {
  recorded: { status: "recorded", ledger: EMPTY_LEDGER },
  "saved-not-reloaded": { status: "saved-not-reloaded" },
  "not-recorded": { status: "not-recorded" },
  "cannot-tell": { status: "cannot-tell", message: "Synthetic unreadable answer." },
};

export const EXPENSE_OUTCOMES: OneOfEach<ExpenseSaveOutcome> = {
  saved: { status: "saved", days: [], viewUpdated: true },
  conflict: { status: "conflict", days: [], message: "Synthetic conflict." },
  "not-saved": { status: "not-saved", message: "Synthetic refusal." },
  unknown: { status: "unknown", message: "Synthetic lost answer." },
};

export const RESTORE_OUTCOMES: OneOfEach<RestoreOutcome> = {
  restored: { status: "restored", workbook: { id: "synthetic-workbook", url: "https://example.test/synthetic" } },
  "sign-in-failed": { status: "sign-in-failed", reason: "closed" },
  "nothing-to-restore": { status: "nothing-to-restore" },
  "not-needed": { status: "not-needed" },
  unknown: { status: "unknown", message: "Synthetic lost answer." },
  failed: { status: "failed", message: "Synthetic refusal." },
};

/** The statuses of one table, typed, for `it.each`. */
export function statusesOf<T extends object>(table: T): (keyof T)[] {
  return Object.keys(table) as (keyof T)[];
}

/** A save port that answers every write with `result` and every check with `check`, and counts what was asked of it. */
export function answeringSave(
  result: () => RecordResult | Promise<RecordResult>,
  check: () => CheckResult | Promise<CheckResult> = () => CHECK_RESULTS["cannot-tell"],
): { readonly save: RemoteSave; readonly asked: { writes: string[]; checks: string[] } } {
  const asked: { writes: string[]; checks: string[] } = { writes: [], checks: [] };
  let ids = 0;
  const write = async (id: string): Promise<RecordResult> => {
    asked.writes.push(id);
    return result();
  };
  return {
    asked,
    save: {
      cadence: "monthly",
      newCommandId: () => `synthetic-command-${String(++ids)}`,
      record: (_request, id) => write(id),
      attach: (_items, id) => write(id),
      backfill: (_earlier, _boundary, id) => write(id),
      recoverRevision: (_target, id) => write(id),
      check: async (id) => {
        asked.checks.push(id);
        return check();
      },
      statementDates: () => Promise.resolve(new Set()),
    },
  };
}
