import type { ExpenseSaveOutcome } from "../../applications/session/expense-model";
import type { Grid } from "../../applications/ledger/sheet-grid";
import type { IsoDate } from "../../core/values/iso-date";
import type { ExpenseCommand, ExpenseDay } from "../../core/expenses/work-expenses";
import {
  type ExpenseConflict,
  type ExpenseHistory,
  exactExpenseCommand,
  parseExpenseHistory,
} from "../../core/expenses/expense-history";
import { writeGridTabs } from "./google-workbook";
import { EXPENSE_METADATA_KEY, EXPENSE_RECORD_ROLE, EXPENSE_VIEW_TITLE } from "./sheets-layout";
import type { RestClient } from "./rest";
import { type AppendLog, type LogWrite, appendLog, initializeLog, readLog } from "./workbook/append-log";
import { buildExpenseView } from "./expenses/expense-view";
import { holdsEveryCommand, sameCommand } from "../../core/integrity/known-commands";

export const EXPENSE_LOG_TITLE = "_FolioDash expenses";
export { EXPENSE_VIEW_TITLE } from "./sheets-layout";
const LOG: AppendLog = {
  key: EXPENSE_METADATA_KEY,
  role: EXPENSE_RECORD_ROLE,
  title: EXPENSE_LOG_TITLE,
  unreachable: "Your work expenses could not be checked with Google. Nothing on this device was changed.",
  unreadable: "Your work expenses could not be read. The copy on this device is kept.",
};

export type ExpenseRead =
  | ({ readonly status: "ok"; readonly initialized: true } & ExpenseHistory)
  | { readonly status: "absent" }
  | { readonly status: "damaged" | "unavailable"; readonly message: string };
/** The account or device changed before the write, so the request was never sent. */
const CANCELLED = { status: "cancelled" } as const;
export type CheckedExpenseOutcome = ExpenseSaveOutcome & Partial<ExpenseHistory & { readonly initialized: boolean }>;
export type DirectExpenseOutcome = CheckedExpenseOutcome | typeof CANCELLED;

const damaged = (): ExpenseRead => ({
  status: "damaged",
  message:
    "The work expenses in your sheet failed their checks, or their tab is missing. Nothing was changed. Keep your backup and look at Your data.",
});

/** Read-only discovery. The durable anchor survives removal of the records tab, preventing accidental reinitialisation. */
export async function readExpenses(
  rest: RestClient,
  token: string,
  id: string,
  expectedInitialized = false,
): Promise<ExpenseRead> {
  const read = await readLog(rest, token, id, LOG, expectedInitialized);
  if (read.status === "absent" || read.status === "unavailable") return read;
  const history = read.status === "ok" ? parseExpenseHistory(read.payloads) : null;
  return history === null ? damaged() : { status: "ok", initialized: true, ...history };
}
function currentRevision(read: Extract<ExpenseRead, { status: "ok" }>, date: IsoDate): string | null {
  return (
    read.conflicts.find((item) => item.date === date)?.revision ??
    read.days.find((item) => item.date === date)?.revision ??
    null
  );
}
/** What a checked read says about a command it holds. It writes nothing: the readable tab is refreshed by its caller. */
function saved(read: Extract<ExpenseRead, { status: "ok" }>, command: ExpenseCommand): CheckedExpenseOutcome {
  const collision = read.conflicts.find((item) => item.date === command.date);
  const newest = read.days.find((item) => item.date === command.date);
  if (collision !== undefined || newest?.revision !== command.id)
    return {
      ...read,
      status: "conflict",
      message: "This day also changed on another device. Look at both versions before you choose the amounts.",
    };
  return { ...read, status: "saved" };
}

/** Reads the original command without re-appending, and writes nothing. Absence after a lost response remains uncertain. */
export async function checkExpense(
  rest: RestClient,
  token: string,
  id: string,
  command: ExpenseCommand,
  expectedInitialized = true,
): Promise<CheckedExpenseOutcome> {
  const read = await readExpenses(rest, token, id, expectedInitialized);
  if (read.status !== "ok")
    return {
      status: "unknown",
      message: "The save could not be checked yet. Keep this page open and check again before you save anything else.",
    };
  const prior = read.commands.find((item) => item.id === command.id);
  if (prior === undefined)
    return {
      status: "unknown",
      message:
        "That save is not in your sheet yet. Keep these amounts here and check again. Do not save them a second time.",
    };
  if (!sameCommand(prior, command))
    return {
      status: "not-saved",
      message: "Your sheet holds that save with other amounts. Nothing more was written.",
    };
  return saved(read, command);
}

export async function saveExpense(
  rest: RestClient,
  token: string,
  id: string,
  command: ExpenseCommand,
  expectedInitialized = false,
  today?: IsoDate,
  alive: () => boolean = () => true,
): Promise<DirectExpenseOutcome> {
  if (today !== undefined && command.date > today)
    return {
      status: "not-saved",
      message: "You can look at a day ahead, but you can save it only when it comes.",
    };
  if (exactExpenseCommand(command) === null)
    return { status: "not-saved", message: "Check the amounts, and choose a day from Monday to Friday." };
  let read = await readExpenses(rest, token, id, expectedInitialized);
  if (!alive()) return CANCELLED;
  if (read.status === "absent") {
    await initializeLog(rest, token, id, LOG);
    read = await readExpenses(rest, token, id);
    // No command append has been attempted yet, even if the structural setup
    // response was lost. Do not strand an unsent command as an uncertain save.
    if (read.status !== "ok")
      return {
        status: "not-saved",
        message:
          "FolioDash could not confirm that your sheet is ready for expenses. No entry was sent. Check the connection to Google, then try again.",
      };
  }
  if (read.status !== "ok") return { status: "not-saved", message: read.message };
  const prior = read.commands.find((item) => item.id === command.id);
  if (prior !== undefined) {
    if (!sameCommand(prior, command))
      return {
        status: "not-saved",
        message: "Your sheet holds another entry under that save, so this one was not saved.",
      };
    return saved(read, command);
  }
  if (currentRevision(read, command.date) !== command.expectedRevision)
    return {
      ...read,
      status: "conflict",
      message: "This day changed since you opened it. Look at its amounts now before you save a correction.",
    };
  const append = await appendLog(rest, token, id, LOG, [command], alive);
  if (append.status === "cancelled") return CANCELLED;
  if (append.status === "unavailable") return { status: "not-saved", message: append.message };
  if (append.status === "missing-tab")
    return { status: "not-saved", message: "The tab for expenses is missing from your sheet. Nothing was saved." };
  if (append.status === "not-written")
    return {
      status: "not-saved",
      message: "Google refused this save. What you entered is still here. Reconnect, then try again.",
    };
  return checkExpense(rest, token, id, command, true);
}

/**
 * Exact values, typed dates and explicit partial/conflict states; no spreadsheet calculation alternatives. `alive` is
 * the last look before the write: when it says no, nothing is sent and the answer is false.
 */
export async function refreshExpenseView(
  rest: RestClient,
  token: string,
  id: string,
  days: readonly ExpenseDay[],
  conflicts: readonly ExpenseConflict[] = [],
  today?: IsoDate,
  alive: () => boolean = () => true,
): Promise<boolean> {
  const tab = { title: EXPENSE_VIEW_TITLE, grid: expenseView(days, conflicts, today) };
  return (await writeGridTabs(rest, token, id, [tab], { alive })).ok;
}

/** The same checked expense projection is used after saves and workbook organization. */
export function expenseView(
  days: readonly ExpenseDay[],
  conflicts: readonly ExpenseConflict[] = [],
  today?: IsoDate,
): Grid {
  return buildExpenseView(days, conflicts, today);
}

/**
 * Explicit recovery into an absent or verified empty store. Existing history is never cleared or replaced. The readable
 * tab is refreshed by its caller.
 */
export async function restoreExpenses(
  rest: RestClient,
  token: string,
  id: string,
  commands: readonly ExpenseCommand[],
  alive: () => boolean = () => true,
): Promise<ExpenseRead | typeof CANCELLED> {
  const history = parseExpenseHistory(commands);
  if (history === null)
    return { status: "damaged", message: "This backup of your expenses is not valid. Nothing was written." };
  const before = await readExpenses(rest, token, id);
  if (!alive()) return CANCELLED;
  if (before.status === "ok" && holdsEveryCommand(before.commands, history.commands)) return before;
  if (before.status !== "absent" && (before.status !== "ok" || before.commands.length !== 0)) {
    return {
      status: "damaged",
      message:
        before.status === "unavailable"
          ? "Google could not be checked. Nothing was restored. Keep the backup and reconnect."
          : "Expenses can only be restored into a sheet that has none. What your sheet holds was not replaced.",
    };
  }
  let setup: LogWrite;
  if (before.status === "absent") {
    // A new log, header, ownership markers and all commands are one atomic batch.
    setup = await initializeLog(rest, token, id, LOG, commands);
  } else {
    // A refused earlier day save may have left an owned log with just its header.
    // Append the complete recovery in one request; never clear or recreate that log.
    // A competing writer can add records after the empty check. Their records remain,
    // and same-day siblings become explicit conflicts in the checked read-back.
    const append = await appendLog(rest, token, id, LOG, commands, alive);
    if (append.status === "cancelled") return CANCELLED;
    if (append.status === "unavailable")
      return {
        status: "damaged",
        message: "Google could not confirm that your sheet has no expenses yet. Nothing was restored.",
      };
    if (append.status === "missing-tab")
      return {
        status: "damaged",
        message: "The tab for expenses is missing from your sheet. Nothing was restored.",
      };
    setup = append.status;
  }
  // A lost response is reconciled by reading, never by submitting recovery again.
  const read = await readExpenses(rest, token, id, true);
  if (setup === "unknown" && read.status !== "ok")
    return {
      status: "unavailable",
      message:
        "Google's answer was lost, so the restore is not confirmed yet. Keep the backup and check your sheet before you try again.",
    };
  if (setup === "not-written" && read.status !== "ok")
    return {
      status: "damaged",
      message: "Google did not accept the restore. Nothing was restored, and your backup is unchanged.",
    };
  // Google accepted the records, so a read-back that cannot show them leaves the outcome open; it is never "not saved".
  if (read.status !== "ok")
    return {
      status: "unavailable",
      message: "The restore of your expenses could not be confirmed. Keep your backup and check before you try again.",
    };
  if (!holdsEveryCommand(read.commands, history.commands))
    return setup === "not-written"
      ? {
          status: "damaged",
          message:
            "Your expenses were not restored. What your sheet holds is unchanged. Keep the backup and reconnect before you try again.",
        }
      : {
          status: "unavailable",
          message:
            "The restore of your expenses could not be confirmed. Keep your backup and check before you try again.",
        };
  return read;
}
