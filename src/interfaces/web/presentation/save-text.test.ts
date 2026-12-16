import { describe, expect, it } from "vitest";
import type { RecordResult } from "../../../applications/import/import-model";
import type { ExpenseAmounts } from "../../../core/expenses/work-expenses";
import { EMPTY_LEDGER } from "../../../core/portfolio/ledger";
import { parseIsoDate } from "../../../core/values/iso-date";
import { byStatus, saveText } from "./save-text";

// The words that arrive with a result. They are never a sentence of the module, so a lost one is seen at once.
const message = "What the save said.";
const messages = ["First reason.", "Second reason."];
const recorded = { status: "recorded", ledger: EMPTY_LEDGER } as const;
const notReloaded = { status: "saved-not-reloaded" } as const;
const notSaved = { status: "not-saved", message } as const;
const stale = { status: "stale" } as const;
const rejected = { status: "rejected", messages } as const;
const damaged = { status: "damaged", message } as const;
const unknown = { status: "unknown", message } as const;
const notRecorded = { status: "not-recorded" } as const;
const cannotTell = { status: "cannot-tell", message } as const;

it("says not to repeat an uncertain save, and how to find out", () => {
  expect(saveText.doNotRepeat(true)).toBe(
    "Do not try again yet. Checking only reads your spreadsheet and changes nothing.",
  );
  expect(saveText.doNotRepeat(false)).toBe(
    "Do not try again yet. Connect your spreadsheet first, then look in your history for this.",
  );
});

describe("one statement", () => {
  const { statement } = saveText;

  it("heads each result", () => {
    expect(statement.title).toEqual({
      "not-saved": "Not saved",
      stale: "Review is out of date",
      rejected: "Not saved",
      damaged: "Not saved",
      "saved-not-reloaded": "Saved, but not reloaded",
      unknown: "The result is not known yet",
    });
  });

  it("says what each result means", () => {
    expect(statement.text(notSaved)).toBe(message);
    expect(statement.text(stale)).toBe(
      "Your history changed after this review, so this was not saved. Review it again with the latest data. Your answers are still here.",
    );
    expect(statement.text(rejected)).toBe("Your spreadsheet did not accept this, so nothing was saved.");
    expect(statement.text(damaged)).toBe(
      `${message} Nothing was saved. Do not save anything else until your history is restored.`,
    );
    expect(statement.text(notReloaded)).toBe(
      "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
    );
    expect(statement.text(unknown)).toBe(message);
    expect(statement.lost).toBe("This may or may not have been saved. Check what happened before trying again.");
  });

  it("says where a saved statement is", () => {
    expect(statement.saved("31 March 2026", true)).toBe(
      "Statement for 31 March 2026 saved to your spreadsheet and checked.",
    );
    expect(statement.saved("31 March 2026", false)).toBe("Statement for 31 March 2026 saved in this browser tab only.");
  });

  it("heads what a check found with the words of a save that came to the same", () => {
    expect(statement.checkedTitle).toEqual({
      "saved-not-reloaded": statement.title["saved-not-reloaded"],
      "not-recorded": statement.title["not-saved"],
      "cannot-tell": statement.title.unknown,
    });
  });

  it("says what a check found", () => {
    expect(statement.checked(notRecorded)).toBe("Your spreadsheet shows this was not saved. You can safely try again.");
    expect(statement.checked(notReloaded)).toBe(statement.text(notReloaded));
    expect(statement.checked(cannotTell)).toBe(message);
    expect(statement.notChecked).toBe(
      "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
    );
  });
});

describe("statements from Excel", () => {
  const { excelImport } = saveText;

  it("says what each result means", () => {
    expect(excelImport.text(notSaved)).toBe(message);
    expect(excelImport.text(stale)).toBe(
      "Your history changed after this review, so this was not saved. Review it again with the latest data. Return to statement selection for the remaining statements. Reconnect in Your data if Google could not be checked.",
    );
    expect(excelImport.text(rejected)).toBe(
      "Your spreadsheet did not accept this, so nothing from this statement was saved.",
    );
    expect(excelImport.text(damaged)).toBe(
      `${message} Nothing from this statement was saved. Do not save anything else until your history is restored.`,
    );
    expect(excelImport.text(notReloaded)).toBe(
      "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
    );
    expect(excelImport.text(unknown)).toBe(message);
    expect(excelImport.lost).toBe("This may or may not have been saved. Check what happened before trying again.");
  });

  it("says how far the import got", () => {
    expect(excelImport.progress(5, 2)).toBe(
      "5 statements reviewed. 2 saved and checked. Each statement is saved separately; if saving stops, earlier confirmed statements remain saved.",
    );
    expect(excelImport.statementSaved).toBe("Saved to your spreadsheet and checked.");
    expect(excelImport.statementNotConfirmed).toBe("Not yet confirmed saved.");
    expect(excelImport.stoppedAfter(2)).toBe("Paused after 2 statements were saved");
    expect(excelImport.stoppedAfter(1)).toBe("Paused after 1 statement was saved");
    // That one may be uncertain, so it is not counted as unsaved either.
    expect(excelImport.stoppedAfter(0)).toBe("Paused at the first statement");
    expect(excelImport.done).toBe(
      "All selected statements are saved to your spreadsheet and checked. Your portfolio is ready to view.",
    );
    expect(excelImport.changedBeforeSave).toBe(
      "Your history changed after this review, so this was not saved. Review it again with the latest data. Return to statement selection.",
    );
    expect(excelImport.returnedToSelection).toBe(
      "Returned to statement selection. Reviewed answers will need to be entered again. Confirmed saves remain in your spreadsheet; exclude those dates before continuing.",
    );
  });

  it("says what a check found", () => {
    expect(excelImport.checked(recorded)).toBe(
      "Saved to your spreadsheet and checked. You can continue with the remaining statements.",
    );
    expect(excelImport.checked(notRecorded)).toBe(
      "Your spreadsheet shows this was not saved. You can safely try again.",
    );
    expect(excelImport.checked(notReloaded)).toBe(excelImport.text(notReloaded));
    expect(excelImport.checked(cannotTell)).toBe(message);
    expect(excelImport.notChecked).toBe(
      "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
    );
  });
});

describe("a history file and its bank statements", () => {
  const { historyFile, attachment } = saveText;

  it("says what each result means, and in a run speaks only for the statement that stopped it", () => {
    for (const [text, nothing] of [
      [historyFile.text, "othing from this statement was saved."],
      [attachment.text, "othing was saved."],
    ] as const) {
      expect(text(notSaved)).toBe(`${message} N${nothing}`);
      expect(text(stale)).toBe(
        "Your history changed after this review, so this was not saved. Review it again with the latest data.",
      );
      expect(text(rejected)).toBe(`Your spreadsheet did not accept this, so n${nothing} First reason. Second reason.`);
      expect(text(damaged)).toBe(`${message} N${nothing} Do not save anything else until your history is restored.`);
      expect(text(notReloaded)).toBe(
        "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
      );
      expect(text(unknown)).toBe(message);
      expect(text(recorded)).toBe("");
    }
    for (const { notChecked } of [historyFile, attachment]) expect(notChecked).toBe(saveText.statement.notChecked);
  });

  it("says how far the file got", () => {
    expect(historyFile.stopped("31 March 2026", unknown)).toBe(
      `Statement dated 31 March 2026: ${message} Nothing after it was attempted.`,
    );
    expect(historyFile.stoppedAfter(3)).toBe("Paused after 3 statements were saved");
    expect(historyFile.done(1, 0)).toBe(
      "Done: 1 month saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds.",
    );
    expect(historyFile.done(4, 2)).toBe(
      "Done: 2 bank statements attached, 4 months saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds.",
    );
    expect(historyFile.interrupted).toBe(
      "Something went wrong. Nothing more was sent. Reload, connect again, and choose the file again to resume.",
    );
    expect(historyFile.lost).toBe("This may or may not have been saved. Check what happened before trying again.");
  });

  it("says what a check of a statement found", () => {
    expect(historyFile.checked(notRecorded)).toBe(
      "Your spreadsheet shows this was not saved. You can safely try again. Choose the file again to resume from there.",
    );
    expect(historyFile.checked(notReloaded)).toBe(
      "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
    );
    expect(historyFile.checked(cannotTell)).toBe(message);
  });

  it("says what became of the bank statements", () => {
    expect(attachment.titleNotAttached).toBe("The bank statements were not attached");
    expect(attachment.titleToCheck).toEqual({
      "saved-not-reloaded": "Saved, but not reloaded",
      unknown: "The result is not known yet",
    });
    expect(attachment.notStarted).toBe(
      "Your spreadsheet could not be read to check which bank statements are stored, so nothing was changed. Try again.",
    );
    expect(attachment.lost).toBe("This may or may not have been saved. Check what happened before trying again.");
    expect(attachment.checked(notRecorded)).toBe(
      "Your spreadsheet shows this was not saved. You can safely try again. Choose the file again.",
    );
    expect(attachment.checked(notReloaded)).toBe(
      "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
    );
    expect(attachment.checked(cannotTell)).toBe(message);
  });
});

describe("earlier history and the way back", () => {
  const { earlierHistory, earlierHistoryUndo, previousHistory } = saveText;

  it("says what each result of adding earlier months means", () => {
    expect(earlierHistory.text(recorded)).toBe("Saved to your spreadsheet and checked.");
    expect(earlierHistory.saved).toBe("Saved to your spreadsheet and checked.");
    expect(earlierHistory.text(notSaved)).toBe(message);
    expect(earlierHistory.text(stale)).toBe(
      "Your history changed after this review, so this was not saved. Review it again with the latest data.",
    );
    expect(earlierHistory.text(rejected)).toBe(
      "Your spreadsheet did not accept this, so nothing was saved. First reason. Second reason.",
    );
    expect(earlierHistory.text(damaged)).toBe(
      `${message} Nothing was saved. Do not save anything else until your history is restored.`,
    );
    expect(earlierHistory.text(notReloaded)).toBe(
      "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
    );
    expect(earlierHistory.text(unknown)).toBe(message);
    expect(earlierHistory.lost).toBe("This may or may not have been saved. Check what happened before trying again.");
  });

  it("says what a check of it found", () => {
    expect(earlierHistory.checked(recorded)).toBe("Saved to your spreadsheet and checked.");
    expect(earlierHistory.checked(notRecorded)).toBe(
      "Your spreadsheet shows this was not saved. You can safely try again. Start the review again.",
    );
    expect(earlierHistory.checked(notReloaded)).toBe(
      "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.",
    );
    expect(earlierHistory.checked(cannotTell)).toBe(message);
    expect(earlierHistory.notChecked).toBe(
      "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
    );
  });

  it("says what each result of the way back means", () => {
    expect(earlierHistoryUndo.text(recorded)).toBe("Restored in your spreadsheet and checked.");
    expect(earlierHistoryUndo.saved).toBe("Restored in your spreadsheet and checked.");
    expect(earlierHistoryUndo.text(notSaved)).toBe(message);
    expect(earlierHistoryUndo.text(stale)).toBe(
      "Your history changed after this review, so this was not restored. Review it again with the latest data.",
    );
    expect(earlierHistoryUndo.text(rejected)).toBe(
      "Your spreadsheet did not accept this, so nothing was restored. First reason. Second reason.",
    );
    expect(earlierHistoryUndo.text(damaged)).toBe(`${message} Nothing was restored.`);
    expect(earlierHistoryUndo.text(notReloaded)).toBe(
      "This was restored in your spreadsheet, but could not be read back. Do not restore it again. Check again before continuing.",
    );
    for (const text of [earlierHistoryUndo.text(unknown), earlierHistoryUndo.lost])
      expect(text).toBe("This may or may not have been restored. Check what happened before trying again.");
    expect(earlierHistoryUndo.checked(recorded)).toBe("Restored in your spreadsheet and checked.");
    expect(earlierHistoryUndo.checked(notRecorded)).toBe(
      "Your spreadsheet shows this was not restored. You can safely try again. Open Your data to look at your history first.",
    );
    expect(earlierHistoryUndo.checked(notReloaded)).toBe(earlierHistoryUndo.text(notReloaded));
    expect(earlierHistoryUndo.checked(cannotTell)).toBe(message);
    expect(earlierHistoryUndo.notChecked).toBe(
      "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
    );
  });

  it("says the same way back in Your data's own words", () => {
    expect(previousHistory.title).toEqual({
      recorded: "Previous history restored",
      "not-saved": "History not restored",
      stale: "History not restored",
      rejected: "History not restored",
      damaged: "History not restored",
      "saved-not-reloaded": "Restored, but not reloaded",
      unknown: "The result is not known yet",
    });
    expect(previousHistory.text(recorded)).toBe(
      "Your history and its attached bank statements were restored in your spreadsheet and checked.",
    );
    expect(previousHistory.text(notSaved)).toBe(message);
    expect(previousHistory.text(stale)).toBe(
      "Your history changed after this review, so this was not restored. Review it again with the latest data.",
    );
    expect(previousHistory.text(rejected)).toBe(
      "Your spreadsheet did not accept this, so nothing was restored. First reason. Second reason.",
    );
    expect(previousHistory.text(damaged)).toBe(`${message} Nothing was restored.`);
    expect(previousHistory.text(notReloaded)).toBe(earlierHistoryUndo.text(notReloaded));
    for (const text of [previousHistory.text(unknown), previousHistory.lost])
      expect(text).toBe("This may or may not have been restored. Check what happened before trying again.");
  });

  it("says what a check in Your data found", () => {
    expect(previousHistory.checkedTitle).toEqual({
      recorded: "History change confirmed",
      "saved-not-reloaded": "Restored, but not reloaded",
      "not-recorded": "History not restored",
      "cannot-tell": "The result is not known yet",
    });
    expect(previousHistory.checked(recorded)).toBe("Saved to your spreadsheet and checked.");
    expect(previousHistory.checked(notRecorded)).toBe(
      "Your spreadsheet shows this was not restored. You can safely try again.",
    );
    expect(previousHistory.checked(notReloaded)).toBe(previousHistory.text(notReloaded));
    expect(previousHistory.checked(cannotTell)).toBe(message);
    expect(previousHistory.notChecked).toBe(
      "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
    );
  });
});

describe("the spreadsheet restored from this device", () => {
  const { deviceRestore } = saveText;

  it("says what each result means", () => {
    expect(deviceRestore.title).toEqual({
      restored: "Your spreadsheet was restored",
      "nothing-to-restore": "Nothing to restore",
      "not-needed": "Nothing to restore",
      unknown: "The result is not known yet",
      failed: "Could not restore",
    });
    expect(deviceRestore.text({ status: "restored", workbook: { id: "a", url: "b" } })).toBe(
      "Everything saved on this device was written back, then read back and checked.",
    );
    expect(deviceRestore.text({ status: "nothing-to-restore" })).toBe("This device holds no saved statements.");
    expect(deviceRestore.text({ status: "not-needed" })).toBe("Your spreadsheet is fine.");
    expect(deviceRestore.text(unknown)).toBe(message);
    expect(deviceRestore.text({ status: "failed", message })).toBe(message);
    expect(deviceRestore.checkpointsStay).toBe(
      "Your checkpoints were not restored. They stay on this device, read only, on the Checkpoints screen.",
    );
    expect(deviceRestore.lost).toBe(
      "The result could not be confirmed. Check your spreadsheet and connection before trying again.",
    );
  });
});

describe("work expenses", () => {
  const { expense, expenseRestore } = saveText;
  const saved = { status: "saved", days: [], viewUpdated: true } as const;
  const conflict = { status: "conflict", days: [], message } as const;

  it("says what each result of saving a day means", () => {
    expect(expense.text(saved)).toBe("Saved to your spreadsheet.");
    expect(expense.text({ ...saved, viewUpdated: false })).toBe(
      "Your entry is saved. The readable sheet view needs a refresh; saving again is not needed.",
    );
    expect(expense.savedInDemo).toBe("Saved to this demo preview only. Your spreadsheet was not changed.");
    expect(expense.lost).toBe(
      "This may or may not have been saved. Check what happened before trying again. Keep this entry here until then.",
    );
  });

  it("says what a check or a discard came to", () => {
    expect(expense.checked(saved)).toBe("The original entry is confirmed saved. You can continue.");
    expect(expense.notChecked).toBe(
      "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
    );
    const date = parseIsoDate("2026-03-31");
    if (date === null) throw new Error("The test date is valid.");
    const amounts: ExpenseAmounts = [null, null, null, null, null];
    expect(expense.discarded({ status: "discarded", date, amounts, days: [] })).toBe(
      "Google does not hold that save, so it was discarded. Its amounts are back in the form to save again.",
    );
    expect(expense.discarded({ status: "kept", message })).toBe(message);
    expect(expense.notDiscarded).toBe("Google could not be checked, so the unresolved save was kept.");
  });

  it("says what each result of restoring a backup means", () => {
    expect(expenseRestore.text(saved)).toBe(
      "Expense history restored and checked. Your portfolio records were preserved.",
    );
    expect(expenseRestore.checked(saved)).toBe(
      "The original operation is confirmed and your expense records are checked.",
    );
    expect(expenseRestore.lost).toBe(
      "This may or may not have been restored. Check what happened before trying again. Keep the backup until then.",
    );
    expect(expenseRestore.doNotRepeat).toBe("Check the original operation below before starting another restore.");
  });

  it("keeps the message of every other result", () => {
    for (const text of [expense.text, expense.checked, expenseRestore.text, expenseRestore.checked])
      for (const result of [conflict, notSaved, unknown]) expect(text(result)).toBe(message);
  });
});

describe("checkpoints", () => {
  const { checkpoint } = saveText;

  it("says what a save, a withdrawal, its undo and a check came to", () => {
    const saved = { status: "saved", message: "" } as const;
    const same = { status: "no-change", message } as const;
    expect(checkpoint.added(saved)).toBe("Checkpoint saved.");
    expect(checkpoint.added(same)).toBe("Nothing to change.");
    expect(checkpoint.withdrawn(saved)).toBe("Checkpoint withdrawn.");
    expect(checkpoint.withdrawnNotice).toBe("Checkpoint withdrawn.");
    expect(checkpoint.withdrawn(same)).toBe("That checkpoint was already withdrawn.");
    expect(checkpoint.restored(saved)).toBe("Checkpoint restored.");
    expect(checkpoint.restored(same)).toBe("Nothing to change.");
    expect(checkpoint.checked(saved)).toBe("The earlier save is confirmed.");
    expect(checkpoint.checked(same)).toBe(message);
  });

  it("keeps the message of every other result", () => {
    for (const text of [checkpoint.added, checkpoint.withdrawn, checkpoint.restored, checkpoint.checked])
      for (const status of ["refused", "not-saved", "unknown"] as const)
        expect(text({ status, message })).toBe(message);
  });
});

it("names a save from before that is still without a result", () => {
  expect(saveText.unresolved).toEqual({
    historyInOverview: "A history change needs checking before you save another statement.",
    historyInAccount: "A previous history change needs checking before another portfolio save.",
    expense: "An earlier save is awaiting confirmation. Check that original save before editing another day.",
    checkpoint:
      "A save was sent but its outcome was never confirmed. Nothing else can be saved until it is checked. Checking only reads; it never sends the save again.",
    checkpointElsewhere: "A save from that workbook was never confirmed; it is listed below and included in the copy.",
    checkpointUnreadable: "This device's record of an unsent save for it could not be read; it was left untouched.",
  });
});

describe("a new status", () => {
  it("does not compile until it has a sentence", () => {
    type Grown = RecordResult | { readonly status: "queued" };
    const known = {
      recorded: "a",
      "saved-not-reloaded": "b",
      "not-saved": "c",
      stale: "d",
      rejected: "e",
      damaged: "f",
      unknown: "g",
    };
    // @ts-expect-error "queued" has no sentence.
    byStatus<Grown>(known);
    expect(byStatus<Grown>({ ...known, queued: "h" })({ status: "queued" })).toBe("h");
  });

  it("does not reach a screen's sentences without one", () => {
    const grown = { status: "queued" } as const;
    // @ts-expect-error Each group takes only the statuses it has sentences for.
    const call = (): string => saveText.excelImport.text(grown);
    expect(call).toThrow(TypeError);
  });
});
