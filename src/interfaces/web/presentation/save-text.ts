import type { CheckResult, RecordResult } from "../../../applications/import/import-model";
import type { ExpenseDiscardOutcome, ExpenseSaveOutcome } from "../../../applications/session/expense-model";
import type { RestoreOutcome } from "../../../applications/session/session-model";
import type { UncertainSave } from "../../../applications/session/uncertain-save";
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

/** What a checkpoint save, removal or check came to. The screen's own type has to fit it, status by status. */
interface CheckpointResult {
  readonly status: "saved" | "no-change" | "refused" | "not-saved" | "unknown";
  readonly message: string;
}

const passed = (result: { readonly message: string }): string => result.message;
const joined = (result: { readonly messages: readonly string[] }): string => result.messages.join(" ");

// One sentence for one situation, on every screen (owner decision, 2026-12-16). A way back says "restored".
const NOT_KNOWN = "The result is not known yet";
const LOST = "This may or may not have been saved. Check what happened before trying again.";
const LOST_RESTORE = "This may or may not have been restored. Check what happened before trying again.";
const NOT_CHECKED = "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.";
const NOT_RELOADED =
  "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.";
const NOT_RELOADED_RESTORE =
  "This was restored in your spreadsheet, but could not be read back. Do not restore it again. Check again before continuing.";
const NOT_SAVED_AFTER_ALL = "Your spreadsheet shows this was not saved. You can safely try again.";
const NOT_RESTORED_AFTER_ALL = "Your spreadsheet shows this was not restored. You can safely try again.";
const STALE = "Your history changed after this review, so this was not saved. Review it again with the latest data.";
const STALE_RESTORE =
  "Your history changed after this review, so this was not restored. Review it again with the latest data.";
const SAVED = "Saved to your spreadsheet and checked.";
const RESTORED = "Restored in your spreadsheet and checked.";
const SAVE_NOTHING_ELSE = "Do not save anything else until your history is restored.";

/** In a run of several statements earlier ones may be saved, so only this one is spoken for. */
const NOTHING_OF_IT_SAVED = "Nothing from this statement was saved.";
const REFUSED = "Your spreadsheet did not accept this, so nothing was saved.";
const REFUSED_RESTORE = "Your spreadsheet did not accept this, so nothing was restored.";
const REFUSED_IN_RUN = "Your spreadsheet did not accept this, so nothing from this statement was saved.";

/** How far a run of several statements came. Before the first one no count is given, since that one may be uncertain. */
function pausedAfter(saved: number): string {
  return saved === 0
    ? "Paused at the first statement"
    : `Paused after ${countOf(saved, "statement was", "statements were")} saved`;
}

const CHECKPOINT_REMOVED = "Checkpoint removed.";

const historyFileText = byStatus<RecordResult>({
  // A run never stops on a recorded statement, so there is nothing to explain.
  recorded: "",
  "not-saved": ({ message }) => `${message} ${NOTHING_OF_IT_SAVED}`,
  stale: STALE,
  rejected: (result) => `${REFUSED_IN_RUN} ${joined(result)}`,
  damaged: ({ message }) => `${message} ${NOTHING_OF_IT_SAVED} ${SAVE_NOTHING_ELSE}`,
  "saved-not-reloaded": NOT_RELOADED,
  unknown: passed,
});

/**
 * The sentence each screen shows for a save result, by status. Every save message comes from here.
 *
 * @catalogue Words
 * @instead a screen's own sentence for a save result
 */
export const saveText = {
  /** Wherever something is kept before a spreadsheet is connected: one sentence, so every screen says it the same way. */
  notConnected: "Not connected to Google yet: kept in this browser tab only, and lost when it reloads.",

  /** Beside an uncertain save. Without a spreadsheet there is no check to press, so it says how to get to one. */
  doNotRepeat: (connected: boolean): string =>
    connected
      ? "Do not try again yet. Checking only reads your spreadsheet and changes nothing."
      : "Do not try again yet. Connect your spreadsheet first, then look in your history for this.",

  /** One statement, saved from its review. */
  statement: {
    title: {
      "not-saved": "Not saved",
      stale: "Review is out of date",
      rejected: "Not saved",
      damaged: "Not saved",
      "saved-not-reloaded": "Saved, but not reloaded",
      unknown: NOT_KNOWN,
    } satisfies Record<SaveProblem["status"], string>,
    /** The messages of a rejection are listed by the screen, below this sentence. */
    text: byStatus<SaveProblem>({
      "not-saved": passed,
      stale: `${STALE} Your answers are still here.`,
      rejected: REFUSED,
      damaged: ({ message }) => `${message} Nothing was saved. ${SAVE_NOTHING_ELSE}`,
      "saved-not-reloaded": NOT_RELOADED,
      unknown: passed,
    }),
    saved: (date: string, inSpreadsheet: boolean): string =>
      `Statement for ${date} ${inSpreadsheet ? "saved to your spreadsheet and checked" : "saved in this browser tab only"}.`,
    lost: LOST,
    checkedTitle: {
      "saved-not-reloaded": "Saved, but not reloaded",
      "not-recorded": "Not saved",
      "cannot-tell": NOT_KNOWN,
    } satisfies Record<CheckProblem["status"], string>,
    checked: byStatus<CheckProblem>({
      "saved-not-reloaded": NOT_RELOADED,
      "not-recorded": NOT_SAVED_AFTER_ALL,
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** Several statements from Excel files, saved one after the other. */
  excelImport: {
    /** The messages of a rejection are listed by the screen, below this sentence. */
    text: byStatus<SaveProblem>({
      "not-saved": passed,
      stale: `${STALE} Return to statement selection for the remaining statements. Reconnect in Your data if Google could not be checked.`,
      rejected: REFUSED_IN_RUN,
      damaged: ({ message }) => `${message} ${NOTHING_OF_IT_SAVED} ${SAVE_NOTHING_ELSE}`,
      "saved-not-reloaded": NOT_RELOADED,
      unknown: passed,
    }),
    progress: (total: number, saved: number): string =>
      `${String(total)} statements reviewed. ${String(saved)} saved and checked. Each statement is saved separately; if saving stops, earlier confirmed statements remain saved.`,
    statementSaved: SAVED,
    statementNotConfirmed: "Not yet confirmed saved.",
    stoppedAfter: pausedAfter,
    done: "All selected statements are saved to your spreadsheet and checked. Your portfolio is ready to view.",
    changedBeforeSave: `${STALE} Return to statement selection.`,
    returnedToSelection:
      "Returned to statement selection. Reviewed answers will need to be entered again. Confirmed saves remain in your spreadsheet; exclude those dates before continuing.",
    lost: LOST,
    checked: byStatus<CheckResult>({
      recorded: `${SAVED} You can continue with the remaining statements.`,
      "saved-not-reloaded": NOT_RELOADED,
      "not-recorded": NOT_SAVED_AFTER_ALL,
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** A history file, saved one statement after the other. */
  historyFile: {
    text: historyFileText,
    stopped: (date: string, failure: RecordResult): string =>
      `Statement dated ${date}: ${historyFileText(failure)} Nothing after it was attempted.`,
    stoppedAfter: pausedAfter,
    done: (saved: number, attached: number): string =>
      `Done: ${attached > 0 ? `${countOf(attached, "bank statement")} attached, ` : ""}${countOf(saved, "month")} saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds.`,
    /** The run itself failed, outside any one save. */
    interrupted:
      "Something went wrong. Nothing more was sent. Reload, connect again, and choose the file again to resume.",
    lost: LOST,
    checked: byStatus<CheckProblem>({
      "saved-not-reloaded": NOT_RELOADED,
      "not-recorded": `${NOT_SAVED_AFTER_ALL} Choose the file again to resume from there.`,
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** Bank statements attached to months that are already saved, in one step before a history file is saved. */
  attachment: {
    titleNotAttached: "The bank statements were not attached",
    titleToCheck: {
      "saved-not-reloaded": "Saved, but not reloaded",
      unknown: NOT_KNOWN,
    } satisfies Record<UncertainSave<RecordResult>["status"], string>,
    /** Every attachment is sent in one step before any statement, so here nothing at all was saved. */
    text: byStatus<RecordResult>({
      // A recorded attachment goes on to the statements, so there is nothing to explain.
      recorded: "",
      "not-saved": ({ message }) => `${message} Nothing was saved.`,
      stale: STALE,
      rejected: (result) => `${REFUSED} ${joined(result)}`,
      damaged: ({ message }) => `${message} Nothing was saved. ${SAVE_NOTHING_ELSE}`,
      "saved-not-reloaded": NOT_RELOADED,
      unknown: passed,
    }),
    /** The stored statements could not be read, so the attachment was never sent. */
    notStarted:
      "Your spreadsheet could not be read to check which bank statements are stored, so nothing was changed. Try again.",
    lost: LOST,
    checked: byStatus<CheckProblem>({
      "saved-not-reloaded": NOT_RELOADED,
      "not-recorded": `${NOT_SAVED_AFTER_ALL} Choose the file again.`,
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** Earlier months inserted before the first saved one. */
  earlierHistory: {
    text: byStatus<RecordResult>({
      recorded: SAVED,
      "not-saved": passed,
      stale: STALE,
      rejected: (result) => `${REFUSED} ${joined(result)}`,
      damaged: ({ message }) => `${message} Nothing was saved. ${SAVE_NOTHING_ELSE}`,
      "saved-not-reloaded": NOT_RELOADED,
      unknown: passed,
    }),
    saved: SAVED,
    lost: LOST,
    checked: byStatus<CheckResult>({
      recorded: SAVED,
      "saved-not-reloaded": NOT_RELOADED,
      "not-recorded": `${NOT_SAVED_AFTER_ALL} Start the review again.`,
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** The way back offered straight after earlier months were inserted. */
  earlierHistoryUndo: {
    text: byStatus<RecordResult>({
      recorded: RESTORED,
      "not-saved": passed,
      stale: STALE_RESTORE,
      rejected: (result) => `${REFUSED_RESTORE} ${joined(result)}`,
      damaged: ({ message }) => `${message} Nothing was restored.`,
      "saved-not-reloaded": NOT_RELOADED_RESTORE,
      unknown: LOST_RESTORE,
    }),
    saved: RESTORED,
    lost: LOST_RESTORE,
    checked: byStatus<CheckResult>({
      recorded: RESTORED,
      "saved-not-reloaded": NOT_RELOADED_RESTORE,
      "not-recorded": `${NOT_RESTORED_AFTER_ALL} Open Your data to look at your history first.`,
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
      "saved-not-reloaded": "Restored, but not reloaded",
      unknown: NOT_KNOWN,
    } satisfies Record<RecordResult["status"], string>,
    text: byStatus<RecordResult>({
      recorded: "Your history and its attached bank statements were restored in your spreadsheet and checked.",
      "not-saved": passed,
      stale: STALE_RESTORE,
      rejected: (result) => `${REFUSED_RESTORE} ${joined(result)}`,
      damaged: ({ message }) => `${message} Nothing was restored.`,
      "saved-not-reloaded": NOT_RELOADED_RESTORE,
      unknown: LOST_RESTORE,
    }),
    lost: LOST_RESTORE,
    checkedTitle: {
      recorded: "History change confirmed",
      "saved-not-reloaded": "Restored, but not reloaded",
      "not-recorded": "History not restored",
      "cannot-tell": NOT_KNOWN,
    } satisfies Record<CheckResult["status"], string>,
    checked: byStatus<CheckResult>({
      recorded: SAVED,
      "saved-not-reloaded": NOT_RELOADED_RESTORE,
      "not-recorded": NOT_RESTORED_AFTER_ALL,
      "cannot-tell": passed,
    }),
    notChecked: NOT_CHECKED,
  },

  /** The spreadsheet written again from this device's copy. A failed sign-in has the account screen's own words. */
  deviceRestore: {
    title: {
      restored: "Your spreadsheet was restored",
      "nothing-to-restore": "Nothing to restore",
      "not-needed": "Nothing to restore",
      unknown: NOT_KNOWN,
      failed: "Could not restore",
    } satisfies Record<Restored["status"], string>,
    text: byStatus<Restored>({
      restored: "Everything saved on this device was written back, then read back and checked.",
      "nothing-to-restore": "This device holds no saved statements.",
      "not-needed": "Your spreadsheet is fine.",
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
          ? "Saved to your spreadsheet."
          : "Your entry is saved. The readable sheet view needs a refresh; saving again is not needed.",
      conflict: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    savedInDemo: "Saved to this demo preview only. Your spreadsheet was not changed.",
    lost: `${LOST} Keep this entry here until then.`,
    checked: byStatus<ExpenseSaveOutcome>({
      saved: "The original entry is confirmed saved. You can continue.",
      conflict: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    notChecked: NOT_CHECKED,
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
    lost: `${LOST_RESTORE} Keep the backup until then.`,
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
    removed: byStatus<CheckpointResult>({
      saved: CHECKPOINT_REMOVED,
      "no-change": "That checkpoint was already removed.",
      refused: passed,
      "not-saved": passed,
      unknown: passed,
    }),
    /** Beside Undo, for as long as the removal can be taken back. */
    removedNotice: CHECKPOINT_REMOVED,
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
