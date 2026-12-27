// Saves: known failures, unknown outcomes, and long runs. Sentences are presentation/save-text.ts, word for word.
import { divider } from "./signed-in/parts.mjs";
import { message, card, words, heading, progress } from "./wrong-kit.mjs";

const NOT_KNOWN = "The result is not known yet";
const LOST = "This may or may not have been saved. Check what happened before trying again.";
const DO_NOT = "Do not try again yet. Checking only reads your spreadsheet and changes nothing.";
const DO_NOT_OFFLINE = "Do not try again yet. Connect your spreadsheet first, then look in your history for this.";
const NOT_RELOADED = "This was saved to your spreadsheet, but could not be read back. Do not save it again. Check again before continuing.";
const CHECK = ["Check what happened", { kind: "Accent" }];
const unknown = (c, p, o = {}) => message(c, p, "Unknown", { title: NOT_KNOWN, body: LOST, extra: DO_NOT, actions: [CHECK], ...o });

export const statementSave = [
  [["Known failure: nothing was saved", (p, c) => message(c, p, "Error", { title: "Not saved", body: "Your spreadsheet did not accept this, so nothing was saved." })],
   ["Unknown outcome: check, never send again", (p, c) => unknown(c, p)]],
  [["Checking, only reading", (p, c) => unknown(c, p, { actions: [["Checking the save…", { kind: "Accent", state: "Busy" }]] })],
   ["Unknown, and no spreadsheet to ask", (p, c) => unknown(c, p, { extra: DO_NOT_OFFLINE, actions: [] })]],
  [["Saved, but not reloaded", (p, c) => message(c, p, "Unknown", { title: "Saved, but not reloaded", body: NOT_RELOADED, actions: [CHECK] })],
   ["The check itself could not run", (p, c) => unknown(c, p, { body: "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly." })]],
  [["After the check: it was not saved", (p, c) => message(c, p, "Error", { title: "Not saved", body: "Your spreadsheet shows this was not saved. You can safely try again." })],
   ["Review is out of date", (p, c) => message(c, p, "Error", { title: "Review is out of date", body: "Your history changed after this review, so this was not saved. Review it again with the latest data. Your answers are still here." })]],
  [["Saved and checked", (p, c) => message(c, p, "Success", { title: "Your portfolio is up to date", body: "Statement for 15 December 2026 saved to your spreadsheet and checked.", hintText: "Spotted a mistake? Change this statement", actions: [["See my portfolio", { kind: "Accent" }], ["Add another date"]] })],
   ["Kept in this tab only", (p, c) => message(c, p, "Warning", { body: "Statement for 15 December 2026 saved in this browser tab only.", extra: "Not connected to Google yet: kept in this browser tab only, and lost when it reloads." })]],
];

// the file holds 12 months and the spreadsheet the first 4, so 8 are left to save; after 4 of them, 30 September is next
function run(c, p, done, line) {
  const s = card(c, p, "Import history");
  heading(s, "Import history");
  words(s, line);
  progress(c, s, done, 8, c.phone ? 324 : 514);
}
// three of the run's month ends, the last saved one first; the totals are the sample portfolio's in those months
const statements = (s, saved) => [["30 April 2026", "74.287,89€"], ["31 May 2026", "76.532,62€"], ["30 June 2026", "77.972,76€"]].forEach(([date, total], i) => {
  divider(s);
  words(s, `${i + saved}. ${date}: 8 funds, ${total}. ${i === 0 ? "Saved to your spreadsheet and checked." : "Not yet confirmed saved."}`);
});
const PAUSED = "Paused after 4 statements were saved";

export const longSaves = [
  [["History file: attaching bank statements", (p, c) => message(c, p, "Busy", { body: "Checking which bank statements are stored, and attaching the missing ones… Keep this page open." })],
   ["History file: saving", (p, c) => run(c, p, 4, "Saving… 4 of 8 saved. Keep this page open.")]],
  [["Paused, known failure", (p, c) => message(c, p, "Error", { title: PAUSED, body: "Statement dated 30 September 2026: Your spreadsheet did not accept this, so nothing from this statement was saved. Nothing after it was attempted.", extra: "Choose the file again to resume from what your spreadsheet holds." })],
   ["Paused, unknown outcome", (p, c) => message(c, p, "Unknown", { title: PAUSED, body: "Statement dated 30 September 2026: " + LOST + " Nothing after it was attempted.", extra: DO_NOT, actions: [CHECK] })]],
  [["History file: done", (p, c) => message(c, p, "Success", { body: "Done: 8 months saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds." })],
   ["History file: the run itself failed", (p, c) => message(c, p, "Error", { title: "This cannot be imported", body: "Something went wrong. Nothing more was sent. Reload, connect again, and choose the file again to resume." })]],
  [["Excel files: saving one by one (3 of the 12 shown)", (p, c) => {
    const s = card(c, p, "Saving");
    words(s, "12 statements reviewed. 4 saved and checked. Each statement is saved separately; if saving stops, earlier confirmed statements remain saved.");
    statements(s, 4);
    words(s, "Saving and checking statement 5 of 12. Keep this page open.");
    progress(c, s, 4, 12, c.phone ? 324 : 514);
  }], ["Excel files: paused with nothing uncertain", (p, c) => message(c, p, "Error", { title: PAUSED, actions: [["Resume remaining statements"]] })]],
  [["Excel files: interrupted, being checked", (p, c) => message(c, p, "Busy", { body: "Checking the interrupted save. Nothing more is being written." })],
   ["Excel files: not connected", (p, c) => message(c, p, "Warning", { body: "Connect to Google before saving. No history has been saved." })]],
  [["Excel files: all saved", (p, c) => {
    message(c, p, "Success", { body: "All selected statements are saved to your spreadsheet and checked. Your portfolio is ready to view.", actions: [["View your portfolio", { kind: "Accent" }]] });
  }], ["Bank statements not attached", (p, c) => message(c, p, "Error", { title: "The bank statements were not attached", body: "Your spreadsheet did not accept this, so nothing was saved.", extra: "Choose the file again to try again." })]],
  [["History file: ready to save", (p, c) => message(c, p, "Result", { title: "Ready", body: "history.json holds 12 statements, from 31 January 2026 to 15 December 2026. Your spreadsheet already holds 4; 8 new months will be saved.", actions: [["Save 8 new months and attach bank statements", { kind: "Accent" }]] })],
   ["History file: nothing to do", (p, c) => message(c, p, "Result", { title: "Ready", body: "history.json holds 12 statements, from 31 January 2026 to 15 December 2026. Your spreadsheet already holds 12; 0 new months will be saved.", extra: "Nothing to do: the spreadsheet already holds this whole history." })]],
];

export const otherSaves = [
  [["Expenses: unknown save, beside the save button", (p, c) => unknown(c, p, { title: undefined, body: LOST + " Keep this entry here until then.", extra: undefined, actions: [["Check save outcome", { kind: "Accent" }], ["It never arrived"]] })],
   ["Expenses: what the check or the discard answered", (p, c) => {
    message(c, p, "Success", { body: "The original entry is confirmed saved. You can continue." });
    message(c, p, "Info", { body: "Google does not hold that save, so it was discarded. Its amounts are back in the form to save again." });
    message(c, p, "Unknown", { body: "Google could not be checked, so the unresolved save was kept." });
  }]],
  [["Expenses: an earlier save is waiting", (p, c) => message(c, p, "Unknown", { body: "An earlier save is awaiting confirmation. Check that original save before editing another day.", actions: [["Check original save", { kind: "Accent" }], ["It never arrived"]] })],
   ["Expenses: saved, view needs a refresh", (p, c) => message(c, p, "Warning", { body: "Your saved entries are in your spreadsheet. Its readable expense view needs a refresh; saving again is not needed." })]],
  [["Checkpoints: unconfirmed save blocks saving", (p, c) => message(c, p, "Unknown", { body: "A save was sent but its outcome was never confirmed. Nothing else can be saved until it is checked. Checking only reads; it never sends the save again.", extra: "Save of 18 November 2026, 84.000,00€", actions: [["Check outcome", { kind: "Accent" }]] })],
   ["Checkpoints: this device cannot read its own record", (p, c) => message(c, p, "Error", { body: "This device's record of a checkpoint save in progress could not be read, so nothing can be saved. It was left untouched. Reload, or use Forget this device only if you accept losing it." })]],
  [["Portfolio history: a restore that is not known", (p, c) => message(c, p, "Unknown", { title: NOT_KNOWN, body: "This may or may not have been restored. Check what happened before trying again.", actions: [CHECK] })],
   ["Portfolio history: a restore that failed", (p, c) => message(c, p, "Error", { title: "History not restored", body: "Your spreadsheet did not accept this, so nothing was restored." })]],
  [["Confirmed saves, short answers", (p, c) => {
    message(c, p, "Success", { body: "Checkpoint saved." });
    message(c, p, "Success", { body: "Saved to your spreadsheet." });
    message(c, p, "Success", { title: "Previous history restored", body: "Your history and its attached bank statements were restored in your spreadsheet and checked." });
  }], ["Demo and earlier history", (p, c) => {
    message(c, p, "Info", { body: "Saved to this demo preview only. Your spreadsheet was not changed." });
    message(c, p, "Success", { body: "Saved to your spreadsheet and checked.", consent: ["I understand this restores the previous history and may remove later changes."], actions: [["Restore the history from before this change", { state: "Disabled" }]] });
  }]],
];
