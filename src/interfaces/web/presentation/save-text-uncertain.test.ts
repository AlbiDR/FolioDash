import { describe, expect, it } from "vitest";
import { saveText } from "./save-text";

// The words that arrive with a result. They are never a sentence of the module, so a lost one is seen at once.
const message = "What the save said.";
const notReloaded = { status: "saved-not-reloaded" } as const;
const stale = { status: "stale" } as const;
const rejected = { status: "rejected", messages: ["First reason.", "Second reason."] } as const;
const unknown = { status: "unknown", message } as const;
const notRecorded = { status: "not-recorded" } as const;
const cannotTell = { status: "cannot-tell", message } as const;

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
    saveText.doNotRepeat(true),
    saveText.doNotRepeat(false),
    ...Object.values(attachment.titleToCheck),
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
    for (const save of imports) expect(save.checked(notReloaded)).toMatch(/\b(saved|restored)\b/u);
  });
});
