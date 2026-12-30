/**
 * What a person reads about a save from before, still without a known result, wherever they meet it. It is the
 * `unresolved` group of `saveText` (save-text.ts), in a file of its own because Portfolio, the first screen, needs it and
 * the rest of those sentences load with the screens that save. Every other screen reads it as `saveText.unresolved`.
 *
 * @catalogue Words
 * @instead `saveText.unresolved` on the first screen, or a screen's own words for an earlier save
 */
export const unresolvedSaveText = {
  historyInOverview: "An earlier change is not confirmed. Check it before you save another statement.",
  historyInAccount: "An earlier change is not confirmed. Check it before you change your portfolio again.",
  expense: "An earlier save is not confirmed. Check it before you change another day.",
  checkpoint:
    "We don't know yet if your last save worked. Check it before you save anything else. Checking changes nothing.",
  checkpointElsewhere: "A save to that sheet was never confirmed. It is listed below and included in the copy.",
  checkpointUnreadable: "This device's note of an unsent save for it could not be read. It is left as it is.",
} as const;
