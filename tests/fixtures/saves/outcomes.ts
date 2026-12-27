// One synthetic example of every status a save-like outcome can have. Each table is keyed by its own union, so a status
// added to a union fails type-checking here until the tests say what the screens do with it.
import type {
  CheckResult,
  ImportReview,
  RecordResult,
  RemoteSave,
} from "../../../src/applications/import/import-model";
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

/** What reading a synthetic bank file answers: a statement to review, or a problem in it. */
export const reviewedFile = (ok = true, statement = statementOf(1100), day = "2026-02-28"): ImportReview => ({
  status: "reviewed",
  dateCandidate: { date: date(day), source: "file-name" },
  sheets: [
    {
      name: "Synthetic sheet",
      raw: { rows: [], date1904: false },
      outcome: ok
        ? { ok: true, statement: { ...statement, total: null, categories: [], adjustments: [] } }
        : { ok: false, issues: [{ code: "synthetic", cell: null, message: "Synthetic problem." }] },
    },
  ],
});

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
  saved: { status: "saved", days: [] },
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

/** The workbook connected when a save is sent, and one connected later. */
export const WORKBOOK = "synthetic-workbook";
export const OTHER_WORKBOOK = "another-synthetic-workbook";

/** What was asked of a save port: the command of each write and check, and the workbook each check was told to look in. */
export interface Asked {
  readonly writes: string[];
  readonly checks: string[];
  readonly workbooks: (string | undefined)[];
}

/**
 * A check with the session's own rule about workbooks, for a save that is in none of them: it looks in the connected one,
 * and answers only when that is the one it was told to look in.
 */
export function foundNowhere(connected: () => string): RemoteSave["check"] {
  return (_id, workbookId) =>
    Promise.resolve(workbookId === connected() ? CHECK_RESULTS["not-recorded"] : CHECK_RESULTS["cannot-tell"]);
}

/** A save port that answers every write with `result` and every check with `check`, and counts what was asked of it. */
export function answeringSave(
  result: () => RecordResult | Promise<RecordResult>,
  check: (...asked: Parameters<RemoteSave["check"]>) => CheckResult | Promise<CheckResult> = () =>
    CHECK_RESULTS["cannot-tell"],
): { readonly save: RemoteSave; readonly asked: Asked } {
  const asked: Asked = { writes: [], checks: [], workbooks: [] };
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
      check: async (id, workbookId) => {
        asked.checks.push(id);
        asked.workbooks.push(workbookId);
        return check(id, workbookId);
      },
      statementDates: () => Promise.resolve(new Set()),
    },
  };
}
