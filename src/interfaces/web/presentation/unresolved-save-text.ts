/**
 * What a person reads about a save from before, still without a known result, wherever they meet it. It is the
 * `unresolved` group of `saveText` (save-text.ts), in a file of its own because Portfolio, the first screen, needs it and
 * the rest of those sentences load with the screens that save. Every other screen reads it as `saveText.unresolved`.
 *
 * @catalogue Words
 * @instead `saveText.unresolved` on the first screen, or a screen's own words for an earlier save
 */
export const unresolvedSaveText = {
  historyInOverview: "A history change needs checking before you save another statement.",
  historyInAccount: "A previous history change needs checking before another portfolio save.",
  expense: "An earlier save is awaiting confirmation. Check that original save before editing another day.",
  checkpoint:
    "A save was sent but its outcome was never confirmed. Nothing else can be saved until it is checked. Checking only reads; it never sends the save again.",
  checkpointElsewhere: "A save from that workbook was never confirmed; it is listed below and included in the copy.",
  checkpointUnreadable: "This device's record of an unsent save for it could not be read; it was left untouched.",
} as const;
