import type { CheckResult, RecordResult } from "../../../applications/import/import-model";
import type { ExpenseDiscardOutcome, ExpenseSaveOutcome } from "../../../applications/session/expense-model";
import type { RestoreOutcome } from "../../../applications/session/session-model";
import { countOf } from "./count-text";

/**
 * What a person reads about a save: whether it is in the spreadsheet, is not, or is not known. The one home for these
 * sentences. A sentence that says "nothing was saved" when that is not certain can make someone save the same money
 * twice, so `unknown` and `saved-not-reloaded` never say it, and a message that comes with a failure is passed on.
 *
 * Each group is one kind of save. In a group, `text` is the result of the save and `checked` the result of checking it
 * later; `lost` is for a save that threw, so its result is unknown, and `notChecked` for a check that threw.
 */

interface Outcome {
  readonly status: string;
}

/** One entry for every status of `Result`: a sentence, or a function when the result brings its own words. */
type TextByStatus<Result extends Outcome> = {
  readonly [Status in Result["status"]]: string | ((result: Result & { readonly status: Status }) => string);
};

/** The sentence for a result. A status with no entry does not compile, so a new one can never show nothing. */
export function byStatus<Result extends Outcome>(texts: TextByStatus<Result>): (result: Result) => string {
  return (result) => {
    const text = texts[result.status as Result["status"]];
    return typeof text === "string" ? text : text(result);
  };
}

/** A save the screen still has to explain. */
export type SaveProblem = Exclude<RecordResult, { readonly status: "recorded" }>;
/** A check the screen still has to explain. */
export type CheckProblem = Exclude<CheckResult, { readonly status: "recorded" }>;
type Restored = Exclude<RestoreOutcome, { readonly status: "sign-in-failed" }>;

/** What a checkpoint save, withdrawal or check came to. The screen's own type has to fit it, status by status. */
interface CheckpointResult {
  readonly status: "saved" | "no-change" | "refused" | "not-saved" | "unknown";
  readonly message: string;
}

const passed = (result: { readonly message: string }): string => result.message;
const joined = (result: { readonly messages: readonly string[] }): string => result.messages.join(" ");

// Words that several screens already share.
const RESPONSE_LOST = "The save response was lost. Check what happened before continuing.";
const NOT_CHECKED = "The spreadsheet could not be checked. Try again shortly.";
const NOT_CHECKED_NOTHING_SENT =
  "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.";
const DO_NOT_START_AGAIN = "Do not start again yet. Checking reads your spreadsheet and writes nothing.";

const STATEMENT_NOT_RELOADED =
  "The statement was recorded in your spreadsheet, but the ledger could not be read back. Do not record it again. Checking reads your spreadsheet and writes nothing.";
const EXCEL_NOT_RELOADED =
  "This statement was saved, but its history could not be read back. Check again before continuing.";
const EARLIER_SAVED = "History saved and checked.";
const EARLIER_NOT_RELOADED = "The change was saved but could not be reloaded.";
const UNDO_DONE = "The previous history was restored and checked.";
// These two screens say the same for `unknown` and `saved-not-reloaded` and drop the message that comes with `unknown`.
// Neither sentence claims a save or its absence. The owner has not yet decided on clearer words.
const UNDO_UNKNOWN = "The recovery result is unknown. Check it before trying again.";
const RECOVERY_UNKNOWN = "The result is not confirmed. Check what happened before trying again.";
const CHECKPOINT_WITHDRAWN = "Checkpoint withdrawn.";

const historyFileText = byStatus<RecordResult>({
  // A run never stops on a recorded statement, so there is nothing to explain.
  recorded: "",
  "not-saved": ({ message }) => `${message} Nothing from this statement was recorded.`,
  stale: "The ledger in the spreadsheet changed while this ran. Nothing from this statement was recorded.",
  rejected: (result) => `The service did not accept this statement: ${joined(result)} Nothing from it was recorded.`,
  damaged: ({ message }) => `${message} Do not record anything until the ledger is restored.`,
  "saved-not-reloaded": "This statement was recorded, but the ledger could not be read back.",
  unknown: passed,
});

export const saveText = {
  /** One statement, saved from its review. */
  statement: {
    title: {
      "not-saved": "Not saved",
      stale: "Review is out of date",
      rejected: "Not saved",
      damaged: "Not saved",
      "saved-not-reloaded": "Saved, but not reloaded",
      unknown: "The result is not known",
    } satisfies Record<SaveProblem["status"], string>,
    /** The messages of a rejection are listed by the screen, below this sentence. */
    text: byStatus<SaveProblem>({
      "not-saved": passed,
      stale:
        "Another device changed your portfolio. This statement was not saved. Your inputs are still here. Start a fresh review against the updated history before confirming again.",
      rejected: "The spreadsheet service checked the statement and did not accept it. Nothing was saved.",
      damaged: ({ message }) => `${message} Nothing was saved. Do not record anything until the ledger is restored.`,
      "saved-not-reloaded": STATEMENT_NOT_RELOADED,
      unknown: passed,
    }),
    saved: (date: string, inSpreadsheet: boolean): string =>
      `Statement for ${date} ${inSpreadsheet ? "saved to your spreadsheet and checked" : "recorded in this browser tab"}.`,
    doNotRepeat: "Do not try again yet. Checking reads your spreadsheet and writes nothing.",
    lost: "The save may or may not have been recorded. Check what happened before trying again.",
    checkedTitle: {
      "saved-not-reloaded": "Saved, but not reloaded",
      "not-recorded": "Not saved",
      "cannot-tell": "The result is not known",
    } satisfies Record<CheckProblem["status"], string>,
    checked: byStatus<CheckProblem>({
      "saved-not-reloaded": STATEMENT_NOT_RELOADED,
      "not-recorded": "The spreadsheet shows this statement was not recorded. It is safe to try again.",
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** Several statements from Excel files, saved one after the other. */
  excelImport: {
    /** The messages of a rejection are listed by the screen instead. */
    text: byStatus<SaveProblem>({
      "not-saved": passed,
      stale:
        "Another device changed your history. Nothing from the stopped statement was saved. Return to selection and review the remaining statements against the updated history; reconnect in Your data if Google could not be checked.",
      rejected: joined,
      damaged: ({ message }) => `${message} Do not save more until your history is recovered.`,
      "saved-not-reloaded": EXCEL_NOT_RELOADED,
      unknown: ({ message }) => `${message} Do not retry this save until its outcome is checked.`,
    }),
    progress: (total: number, saved: number): string =>
      `${String(total)} statements reviewed. ${String(saved)} saved and checked. Each statement is saved separately; if saving stops, earlier confirmed statements remain saved.`,
    statementSaved: "Saved and checked.",
    statementNotConfirmed: "Not yet confirmed saved.",
    stoppedAfter: (saved: number): string => `Import paused after ${String(saved)} confirmed saves`,
    done: "All selected statements are saved to your spreadsheet and checked. Your portfolio is ready to view.",
    changedBeforeSave:
      "Your saved history changed after this review. Return to statement selection and review against the latest history before saving.",
    returnedToSelection:
      "Returned to statement selection. Reviewed answers will need to be entered again. Confirmed saves remain in your spreadsheet; exclude those dates before continuing.",
    lost: RESPONSE_LOST,
    checked: byStatus<CheckResult>({
      recorded: "The statement was saved and read back. You can continue with the remaining statements.",
      "saved-not-reloaded": EXCEL_NOT_RELOADED,
      "not-recorded": "The spreadsheet confirms that this statement was not recorded. You can resume safely.",
      "cannot-tell": passed,
    }),
    notChecked: "The spreadsheet could not be checked. Nothing more was sent. Try checking again when connected.",
  },

  /** A history file, saved one statement after the other. */
  historyFile: {
    text: historyFileText,
    stopped: (date: string, failure: RecordResult): string =>
      `Statement dated ${date}: ${historyFileText(failure)} Nothing after it was attempted.`,
    stoppedAfter: (saved: number): string => `Stopped after ${String(saved)} saved`,
    done: (saved: number, attached: number): string =>
      `Done: ${attached > 0 ? `${countOf(attached, "bank statement")} attached, ` : ""}${countOf(saved, "month")} saved to your spreadsheet and read back. The Overview now shows the ledger the spreadsheet holds.`,
    /** The run itself failed, outside any one save. */
    interrupted:
      "Something went wrong. Nothing more was sent. Reload, connect again, and choose the file again to resume.",
    doNotRepeat: DO_NOT_START_AGAIN,
    lost: RESPONSE_LOST,
    checked: byStatus<CheckProblem>({
      "saved-not-reloaded":
        "That statement was recorded, but the ledger could not be read back. Check again before continuing.",
      "not-recorded":
        "The spreadsheet shows that statement was not recorded. Choose the file again to resume from there.",
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED_NOTHING_SENT,
  },

  /** Bank statements attached to months that are already saved, in one step before a history file is saved. */
  attachment: {
    titleNotAttached: "The bank statements were not attached",
    titleToCheck: "Check the bank-statement attachment",
    /** The history file's own sentences, as today. */
    text: historyFileText,
    /** The stored statements could not be read, so the attachment was never sent. */
    notStarted:
      "Your Google Sheet could not be read to check which bank statements are stored, so nothing was changed. Try again.",
    doNotRepeat: DO_NOT_START_AGAIN,
    lost: "The attachment response was lost. Check what happened before continuing.",
    checked: byStatus<CheckProblem>({
      "saved-not-reloaded":
        "The bank statements were attached, but the ledger could not be read back. Check again before continuing.",
      "not-recorded":
        "The spreadsheet shows the bank statements were not attached. Choose the file again to try again.",
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED_NOTHING_SENT,
  },

  /** Earlier months inserted before the first saved one. */
  earlierHistory: {
    text: byStatus<RecordResult>({
      recorded: EARLIER_SAVED,
      "not-saved": passed,
      stale: "Your history changed. Start the review again using the latest data.",
      rejected: joined,
      damaged: passed,
      "saved-not-reloaded": EARLIER_NOT_RELOADED,
      unknown: passed,
    }),
    saved: EARLIER_SAVED,
    doNotRepeat: "Do not submit this change again until its outcome is checked.",
    lost: "The result is unknown. Check it before trying again.",
    checked: byStatus<CheckResult>({
      recorded: EARLIER_SAVED,
      "saved-not-reloaded": EARLIER_NOT_RELOADED,
      "not-recorded": "The change did not occur. Start a new review against the checked spreadsheet.",
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** The way back offered straight after earlier months were inserted. */
  earlierHistoryUndo: {
    text: byStatus<RecordResult>({
      recorded: UNDO_DONE,
      "not-saved": passed,
      stale: "Your history changed. Recovery was not performed.",
      rejected: joined,
      damaged: passed,
      "saved-not-reloaded": UNDO_UNKNOWN,
      unknown: UNDO_UNKNOWN,
    }),
    saved: UNDO_DONE,
    lost: UNDO_UNKNOWN,
    checked: byStatus<CheckResult>({
      recorded: UNDO_DONE,
      "saved-not-reloaded": EARLIER_NOT_RELOADED,
      "not-recorded": "The recovery did not occur. Open Your data to review the current history before trying again.",
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** The same way back, offered in Your data. */
  previousHistory: {
    title: {
      recorded: "Previous history restored",
      "not-saved": "History not restored",
      stale: "History not restored",
      rejected: "History not restored",
      damaged: "History not restored",
      "saved-not-reloaded": "Check the recovery",
      unknown: "Check the recovery",
    } satisfies Record<RecordResult["status"], string>,
    text: byStatus<RecordResult>({
      recorded: "The portfolio and its attached bank statements were restored and checked.",
      "not-saved": passed,
      stale: "Your history changed. Review the latest data before restoring.",
      rejected: joined,
      damaged: passed,
      "saved-not-reloaded": RECOVERY_UNKNOWN,
      unknown: RECOVERY_UNKNOWN,
    }),
    lost: RECOVERY_UNKNOWN,
    checkedTitle: {
      recorded: "History change confirmed",
      "saved-not-reloaded": "Check the recovery",
      "not-recorded": "History not restored",
      "cannot-tell": "Check the recovery",
    } satisfies Record<CheckResult["status"], string>,
    checked: byStatus<CheckResult>({
      recorded: "The portfolio was read back and checked.",
      "saved-not-reloaded": "The recovery was recorded but the spreadsheet could not be reloaded.",
      "not-recorded": "The spreadsheet shows that the recovery was not recorded. You can review it again.",
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** The spreadsheet written again from this device's copy. A failed sign-in has the account screen's own words. */
  deviceRestore: {
    title: {
      restored: "Your Google Sheet was restored",
      "nothing-to-restore": "Nothing to restore",
      "not-needed": "Nothing to restore",
      unknown: "Restore not confirmed",
      failed: "Could not restore",
    } satisfies Record<Restored["status"], string>,
    text: byStatus<Restored>({
      restored: "Everything saved on this device was written back, then read back and checked.",
      "nothing-to-restore": "This device holds no saved statements.",
      "not-needed": "Your Google Sheet is fine.",
      unknown: passed,
      failed: passed,
    }),
    checkpointsStay:
      "Your checkpoints were not restored. They stay on this device, read only, on the Checkpoints screen.",
    /** Also said by the account screen for any other action that threw. */
    lost: "The result could not be confirmed. Check your spreadsheet and connection before trying again.",
  },

  /** One day of work expenses. */
  expense: {
    text: byStatus<ExpenseSaveOutcome>({
      saved: ({ viewUpdated }) =>
        viewUpdated
          ? "Saved to your Google Sheet."
          : "Your entry is saved. The readable sheet view needs a refresh; saving again is not needed.",
      conflict: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    savedInDemo: "Saved to this demo preview only. Your Google Sheet was not changed.",
    lost: "The save outcome could not be confirmed. Keep this entry here and check the original save before continuing.",
    checked: byStatus<ExpenseSaveOutcome>({
      saved: "The original entry is confirmed saved. You can continue.",
      conflict: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    notChecked: "The original save still could not be checked. Nothing new was submitted.",
    discarded: byStatus<ExpenseDiscardOutcome>({
      discarded: "Google does not hold that save, so it was discarded. Its amounts are back in the form to save again.",
      kept: passed,
    }),
    notDiscarded: "Google could not be checked, so the unresolved save was kept.",
  },

  /** An expense backup written into an empty expense store. */
  expenseRestore: {
    text: byStatus<ExpenseSaveOutcome>({
      saved: "Expense history restored and checked. Your portfolio records were preserved.",
      conflict: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    doNotRepeat: "Check the original operation below before starting another restore.",
    /** For the restore and for its check alike. */
    lost: "Recovery could not be confirmed. Keep the backup and check the original outcome.",
    checked: byStatus<ExpenseSaveOutcome>({
      saved: "The original operation is confirmed and your expense records are checked.",
      conflict: passed,
      "not-saved": passed,
      unknown: passed,
    }),
  },

  checkpoint: {
    added: byStatus<CheckpointResult>({
      saved: "Checkpoint saved.",
      "no-change": "Nothing to change.",
      refused: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    withdrawn: byStatus<CheckpointResult>({
      saved: CHECKPOINT_WITHDRAWN,
      "no-change": "That checkpoint was already withdrawn.",
      refused: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    /** Beside Undo, for as long as the withdrawal can be taken back. */
    withdrawnNotice: CHECKPOINT_WITHDRAWN,
    restored: byStatus<CheckpointResult>({
      saved: "Checkpoint restored.",
      "no-change": "Nothing to change.",
      refused: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    checked: byStatus<CheckpointResult>({
      saved: "The earlier save is confirmed.",
      // Only the check knows why nothing changed: nothing was waiting, or the earlier save was never sent.
      "no-change": passed,
      refused: passed,
      "not-saved": passed,
      unknown: passed,
    }),
  },

  /** A save from before, still without a known result, wherever the person meets it. */
  unresolved: {
    historyInOverview: "A history change needs checking before you save another statement.",
    historyInAccount: "A previous history change needs checking before another portfolio save.",
    expense: "An earlier save is awaiting confirmation. Check that original save before editing another day.",
    checkpoint:
      "A save was sent but its outcome was never confirmed. Nothing else can be saved until it is checked. Checking only reads; it never sends the save again.",
    checkpointElsewhere: "A save from that workbook was never confirmed; it is listed below and included in the copy.",
    checkpointUnreadable: "This device's record of an unsent save for it could not be read; it was left untouched.",
  },
} as const;
