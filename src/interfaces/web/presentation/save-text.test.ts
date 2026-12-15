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

describe("one statement", () => {
  const { statement } = saveText;

  it("heads each result", () => {
    expect(statement.title).toEqual({
      "not-saved": "Not saved",
      stale: "Review is out of date",
      rejected: "Not saved",
      damaged: "Not saved",
      "saved-not-reloaded": "Saved, but not reloaded",
      unknown: "The result is not known",
    });
  });

  it("says what each result means", () => {
    expect(statement.text(notSaved)).toBe(message);
    expect(statement.text(stale)).toBe(
      "Another device changed your portfolio. This statement was not saved. Your inputs are still here. Start a fresh review against the updated history before confirming again.",
    );
    expect(statement.text(rejected)).toBe(
      "The spreadsheet service checked the statement and did not accept it. Nothing was saved.",
    );
    expect(statement.text(damaged)).toBe(
      `${message} Nothing was saved. Do not record anything until the ledger is restored.`,
    );
    expect(statement.text(notReloaded)).toBe(
      "The statement was recorded in your spreadsheet, but the ledger could not be read back. Do not record it again. Checking reads your spreadsheet and writes nothing.",
    );
    expect(statement.text(unknown)).toBe(message);
    expect(statement.doNotRepeat).toBe("Do not try again yet. Checking reads your spreadsheet and writes nothing.");
    expect(statement.lost).toBe("The save may or may not have been recorded. Check what happened before trying again.");
  });

  it("says where a saved statement is", () => {
    expect(statement.saved("31 March 2026", true)).toBe(
      "Statement for 31 March 2026 saved to your spreadsheet and checked.",
    );
    expect(statement.saved("31 March 2026", false)).toBe("Statement for 31 March 2026 recorded in this browser tab.");
  });

  it("heads what a check found with the words of a save that came to the same", () => {
    expect(statement.checkedTitle).toEqual({
      "saved-not-reloaded": statement.title["saved-not-reloaded"],
      "not-recorded": statement.title["not-saved"],
      "cannot-tell": statement.title.unknown,
    });
  });

  it("says what a check found", () => {
    expect(statement.checked(notRecorded)).toBe(
      "The spreadsheet shows this statement was not recorded. It is safe to try again.",
    );
    expect(statement.checked(notReloaded)).toBe(statement.text(notReloaded));
    expect(statement.checked(cannotTell)).toBe(message);
    expect(statement.notChecked).toBe("The spreadsheet could not be checked. Try again shortly.");
  });
});

describe("statements from Excel", () => {
  const { excelImport } = saveText;

  it("says what each result means", () => {
    expect(excelImport.text(notSaved)).toBe(message);
    expect(excelImport.text(stale)).toBe(
      "Another device changed your history. Nothing from the stopped statement was saved. Return to selection and review the remaining statements against the updated history; reconnect in Your data if Google could not be checked.",
    );
    expect(excelImport.text(rejected)).toBe("First reason. Second reason.");
    expect(excelImport.text(damaged)).toBe(`${message} Do not save more until your history is recovered.`);
    expect(excelImport.text(notReloaded)).toBe(
      "This statement was saved, but its history could not be read back. Check again before continuing.",
    );
    expect(excelImport.text(unknown)).toBe(`${message} Do not retry this save until its outcome is checked.`);
    expect(excelImport.lost).toBe("The save response was lost. Check what happened before continuing.");
  });

  it("says how far the import got", () => {
    expect(excelImport.progress(5, 2)).toBe(
      "5 statements reviewed. 2 saved and checked. Each statement is saved separately; if saving stops, earlier confirmed statements remain saved.",
    );
    expect(excelImport.statementSaved).toBe("Saved and checked.");
    expect(excelImport.statementNotConfirmed).toBe("Not yet confirmed saved.");
    expect(excelImport.stoppedAfter(2)).toBe("Import paused after 2 confirmed saves");
    expect(excelImport.done).toBe(
      "All selected statements are saved to your spreadsheet and checked. Your portfolio is ready to view.",
    );
    expect(excelImport.changedBeforeSave).toBe(
      "Your saved history changed after this review. Return to statement selection and review against the latest history before saving.",
    );
    expect(excelImport.returnedToSelection).toBe(
      "Returned to statement selection. Reviewed answers will need to be entered again. Confirmed saves remain in your spreadsheet; exclude those dates before continuing.",
    );
  });

  it("says what a check found", () => {
    expect(excelImport.checked(recorded)).toBe(
      "The statement was saved and read back. You can continue with the remaining statements.",
    );
    expect(excelImport.checked(notRecorded)).toBe(
      "The spreadsheet confirms that this statement was not recorded. You can resume safely.",
    );
    expect(excelImport.checked(notReloaded)).toBe(excelImport.text(notReloaded));
    expect(excelImport.checked(cannotTell)).toBe(message);
    expect(excelImport.notChecked).toBe(
      "The spreadsheet could not be checked. Nothing more was sent. Try checking again when connected.",
    );
  });
});

describe("a history file and its bank statements", () => {
  const { historyFile, attachment } = saveText;

  it("says what each result means, in the same words for both", () => {
    for (const text of [historyFile.text, attachment.text]) {
      expect(text(notSaved)).toBe(`${message} Nothing from this statement was recorded.`);
      expect(text(stale)).toBe(
        "The ledger in the spreadsheet changed while this ran. Nothing from this statement was recorded.",
      );
      expect(text(rejected)).toBe(
        "The service did not accept this statement: First reason. Second reason. Nothing from it was recorded.",
      );
      expect(text(damaged)).toBe(`${message} Do not record anything until the ledger is restored.`);
      expect(text(notReloaded)).toBe("This statement was recorded, but the ledger could not be read back.");
      expect(text(unknown)).toBe(message);
      expect(text(recorded)).toBe("");
    }
    for (const { doNotRepeat, notChecked } of [historyFile, attachment]) {
      expect(doNotRepeat).toBe("Do not start again yet. Checking reads your spreadsheet and writes nothing.");
      expect(notChecked).toBe(
        "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly.",
      );
    }
  });

  it("says how far the file got", () => {
    expect(historyFile.stopped("31 March 2026", unknown)).toBe(
      `Statement dated 31 March 2026: ${message} Nothing after it was attempted.`,
    );
    expect(historyFile.stoppedAfter(3)).toBe("Stopped after 3 saved");
    expect(historyFile.done(1, 0)).toBe(
      "Done: 1 month saved to your spreadsheet and read back. The Overview now shows the ledger the spreadsheet holds.",
    );
    expect(historyFile.done(4, 2)).toBe(
      "Done: 2 bank statements attached, 4 months saved to your spreadsheet and read back. The Overview now shows the ledger the spreadsheet holds.",
    );
    expect(historyFile.interrupted).toBe(
      "Something went wrong. Nothing more was sent. Reload, connect again, and choose the file again to resume.",
    );
    expect(historyFile.lost).toBe("The save response was lost. Check what happened before continuing.");
  });

  it("says what a check of a statement found", () => {
    expect(historyFile.checked(notRecorded)).toBe(
      "The spreadsheet shows that statement was not recorded. Choose the file again to resume from there.",
    );
    expect(historyFile.checked(notReloaded)).toBe(
      "That statement was recorded, but the ledger could not be read back. Check again before continuing.",
    );
    expect(historyFile.checked(cannotTell)).toBe(message);
  });

  it("says what became of the bank statements", () => {
    expect(attachment.titleNotAttached).toBe("The bank statements were not attached");
    expect(attachment.titleToCheck).toBe("Check the bank-statement attachment");
    expect(attachment.notStarted).toBe(
      "Your Google Sheet could not be read to check which bank statements are stored, so nothing was changed. Try again.",
    );
    expect(attachment.lost).toBe("The attachment response was lost. Check what happened before continuing.");
    expect(attachment.checked(notRecorded)).toBe(
      "The spreadsheet shows the bank statements were not attached. Choose the file again to try again.",
    );
    expect(attachment.checked(notReloaded)).toBe(
      "The bank statements were attached, but the ledger could not be read back. Check again before continuing.",
    );
    expect(attachment.checked(cannotTell)).toBe(message);
  });
});

describe("earlier history and the way back", () => {
  const { earlierHistory, earlierHistoryUndo, previousHistory } = saveText;

  it("says what each result of adding earlier months means", () => {
    expect(earlierHistory.text(recorded)).toBe("History saved and checked.");
    expect(earlierHistory.saved).toBe("History saved and checked.");
    expect(earlierHistory.text(notSaved)).toBe(message);
    expect(earlierHistory.text(stale)).toBe("Your history changed. Start the review again using the latest data.");
    expect(earlierHistory.text(rejected)).toBe("First reason. Second reason.");
    expect(earlierHistory.text(damaged)).toBe(message);
    expect(earlierHistory.text(notReloaded)).toBe("The change was saved but could not be reloaded.");
    expect(earlierHistory.text(unknown)).toBe(message);
    expect(earlierHistory.lost).toBe("The result is unknown. Check it before trying again.");
    expect(earlierHistory.doNotRepeat).toBe("Do not submit this change again until its outcome is checked.");
  });

  it("says what a check of it found", () => {
    expect(earlierHistory.checked(recorded)).toBe("History saved and checked.");
    expect(earlierHistory.checked(notRecorded)).toBe(
      "The change did not occur. Start a new review against the checked spreadsheet.",
    );
    expect(earlierHistory.checked(notReloaded)).toBe("The change was saved but could not be reloaded.");
    expect(earlierHistory.checked(cannotTell)).toBe(message);
    expect(earlierHistory.notChecked).toBe("The spreadsheet could not be checked. Try again shortly.");
  });

  it("says what each result of the way back means", () => {
    expect(earlierHistoryUndo.text(recorded)).toBe("The previous history was restored and checked.");
    expect(earlierHistoryUndo.saved).toBe("The previous history was restored and checked.");
    expect(earlierHistoryUndo.text(notSaved)).toBe(message);
    expect(earlierHistoryUndo.text(stale)).toBe("Your history changed. Recovery was not performed.");
    expect(earlierHistoryUndo.text(rejected)).toBe("First reason. Second reason.");
    expect(earlierHistoryUndo.text(damaged)).toBe(message);
    for (const text of [
      earlierHistoryUndo.text(notReloaded),
      earlierHistoryUndo.text(unknown),
      earlierHistoryUndo.lost,
    ])
      expect(text).toBe("The recovery result is unknown. Check it before trying again.");
    expect(earlierHistoryUndo.checked(recorded)).toBe("The previous history was restored and checked.");
    expect(earlierHistoryUndo.checked(notRecorded)).toBe(
      "The recovery did not occur. Open Your data to review the current history before trying again.",
    );
    expect(earlierHistoryUndo.checked(notReloaded)).toBe("The change was saved but could not be reloaded.");
    expect(earlierHistoryUndo.checked(cannotTell)).toBe(message);
    expect(earlierHistoryUndo.notChecked).toBe("The spreadsheet could not be checked. Try again shortly.");
  });

  it("says the same way back in Your data's own words", () => {
    expect(previousHistory.title).toEqual({
      recorded: "Previous history restored",
      "not-saved": "History not restored",
      stale: "History not restored",
      rejected: "History not restored",
      damaged: "History not restored",
      "saved-not-reloaded": "Check the recovery",
      unknown: "Check the recovery",
    });
    expect(previousHistory.text(recorded)).toBe(
      "The portfolio and its attached bank statements were restored and checked.",
    );
    expect(previousHistory.text(notSaved)).toBe(message);
    expect(previousHistory.text(stale)).toBe("Your history changed. Review the latest data before restoring.");
    expect(previousHistory.text(rejected)).toBe("First reason. Second reason.");
    expect(previousHistory.text(damaged)).toBe(message);
    for (const text of [previousHistory.text(notReloaded), previousHistory.text(unknown), previousHistory.lost])
      expect(text).toBe("The result is not confirmed. Check what happened before trying again.");
  });

  it("says what a check in Your data found", () => {
    expect(previousHistory.checkedTitle).toEqual({
      recorded: "History change confirmed",
      "saved-not-reloaded": "Check the recovery",
      "not-recorded": "History not restored",
      "cannot-tell": "Check the recovery",
    });
    expect(previousHistory.checked(recorded)).toBe("The portfolio was read back and checked.");
    expect(previousHistory.checked(notRecorded)).toBe(
      "The spreadsheet shows that the recovery was not recorded. You can review it again.",
    );
    expect(previousHistory.checked(notReloaded)).toBe(
      "The recovery was recorded but the spreadsheet could not be reloaded.",
    );
    expect(previousHistory.checked(cannotTell)).toBe(message);
    expect(previousHistory.notChecked).toBe("The spreadsheet could not be checked. Try again shortly.");
  });
});

describe("the spreadsheet restored from this device", () => {
  const { deviceRestore } = saveText;

  it("says what each result means", () => {
    expect(deviceRestore.title).toEqual({
      restored: "Your Google Sheet was restored",
      "nothing-to-restore": "Nothing to restore",
      "not-needed": "Nothing to restore",
      unknown: "Restore not confirmed",
      failed: "Could not restore",
    });
    expect(deviceRestore.text({ status: "restored", workbook: { id: "a", url: "b" } })).toBe(
      "Everything saved on this device was written back, then read back and checked.",
    );
    expect(deviceRestore.text({ status: "nothing-to-restore" })).toBe("This device holds no saved statements.");
    expect(deviceRestore.text({ status: "not-needed" })).toBe("Your Google Sheet is fine.");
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
    expect(expense.text(saved)).toBe("Saved to your Google Sheet.");
    expect(expense.text({ ...saved, viewUpdated: false })).toBe(
      "Your entry is saved. The readable sheet view needs a refresh; saving again is not needed.",
    );
    expect(expense.savedInDemo).toBe("Saved to this demo preview only. Your Google Sheet was not changed.");
    expect(expense.lost).toBe(
      "The save outcome could not be confirmed. Keep this entry here and check the original save before continuing.",
    );
  });

  it("says what a check or a discard came to", () => {
    expect(expense.checked(saved)).toBe("The original entry is confirmed saved. You can continue.");
    expect(expense.notChecked).toBe("The original save still could not be checked. Nothing new was submitted.");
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
      "Recovery could not be confirmed. Keep the backup and check the original outcome.",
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

describe("a save that is not known to have failed", () => {
  const {
    statement,
    excelImport,
    historyFile,
    attachment,
    earlierHistory,
    earlierHistoryUndo,
    previousHistory,
    deviceRestore,
    expense,
    expenseRestore,
    checkpoint,
  } = saveText;
  const imports = [
    statement,
    excelImport,
    historyFile,
    attachment,
    earlierHistory,
    earlierHistoryUndo,
    previousHistory,
  ];
  const uncertain = [
    statement.title.unknown,
    statement.title["saved-not-reloaded"],
    statement.doNotRepeat,
    attachment.titleToCheck,
    previousHistory.title.unknown,
    previousHistory.title["saved-not-reloaded"],
    previousHistory.checkedTitle["saved-not-reloaded"],
    previousHistory.checkedTitle["cannot-tell"],
    deviceRestore.title.unknown,
    ...imports.flatMap((save) => [
      save.text(unknown),
      save.text(notReloaded),
      save.checked(notReloaded),
      save.checked(cannotTell),
      save.lost,
      save.notChecked,
    ]),
    deviceRestore.text(unknown),
    deviceRestore.lost,
    ...[expense.text, expense.checked, expenseRestore.text, expenseRestore.checked].map((text) => text(unknown)),
    expense.lost,
    expense.notChecked,
    expenseRestore.lost,
    ...[checkpoint.added, checkpoint.withdrawn, checkpoint.restored, checkpoint.checked].map((text) => text(unknown)),
  ];

  it("never reads as one that did: nothing says that nothing was saved", () => {
    const denial =
      /\b(nothing (?!more|new)(\S+ )*(saved|recorded|written|sent|submitted|changed|attached|restored)|not (been )?(saved|recorded|written|sent|submitted|attached|restored|performed)|did not (occur|happen)|safe to try again|try again now)\b/iu;
    // The pattern does catch the sentences that rightly say it.
    for (const text of [statement.text(stale), statement.text(rejected), earlierHistory.checked(notRecorded)])
      expect(text).toMatch(denial);
    for (const text of uncertain) {
      expect(text).not.toBe("");
      expect(text).not.toMatch(denial);
    }
  });

  it("tells a save that is in the spreadsheet from one that may not be", () => {
    for (const save of [statement, excelImport, historyFile, attachment, earlierHistory]) {
      expect(save.text(notReloaded)).not.toBe(save.text(unknown));
      expect(save.text(notReloaded)).toMatch(/\b(saved|recorded)\b/u);
      expect(save.lost).not.toMatch(/\bwas (saved|recorded)\b/u);
    }
    for (const save of imports) expect(save.checked(notReloaded)).toMatch(/\b(saved|recorded|attached)\b/u);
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
