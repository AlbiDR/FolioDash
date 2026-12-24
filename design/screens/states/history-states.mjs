// Import history: the JSON history file. Not connected stands in history-view.tsx for a missing `save`, but
// app-import-routes.tsx always passes one, so nobody sees it today: signed out, a save pauses at the first statement. Words are features/history/* and presentation/save-text.ts.
import { instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { history } from "../import.mjs";
import { message, words, full } from "../wrong-kit.mjs";

/** The page's own section (import.mjs), with what stands above its file field or came of the file. after(card, context): the context inside the card's padding. */
const section = (c, p, { warning, file, field, after } = {}) => {
  const s = history(p, c.phone, file, field === "Disabled", warning && ((h) => message(c, h, "Warning", { body: warning })));
  after?.(s, { ...c, width: c.width - (c.phone ? 34 : 50) });
};
const FILE = "history.json";
const CARRIES = "Each month in this file carries its exact bank statement. Any month your spreadsheet holds without its statement gets it attached, in one step. The figures already saved do not change, and a statement that does not reproduce its month is refused.";
const holds = (already, months) => `${FILE} holds 12 statements, from 31 January 2026 to 15 December 2026. Your spreadsheet already holds ${already}; ${months} will be saved.`;
const LOST = "This may or may not have been saved. Check what happened before trying again.", DO_NOT = "Do not try again yet. Checking only reads your spreadsheet and changes nothing.";
const CHECK = [["Check what happened", { kind: "Accent" }]];

export const historyFile = [
  [["In the code, but the app never shows it today: not connected, file field locked", (p, c) => section(c, p, { warning: "Connect to your spreadsheet on the Your data screen first. Nothing can be saved until then.", field: "Disabled" })],
   ["No file yet: signed out or connected", (p, c) => section(c, p)]],
  [["Every month is saved, some without their bank statement", (p, c) => section(c, p, { file: FILE, after: (s, inside) => message(inside, s, "Result", { title: "Ready", body: holds(12, "0 new months") + "\n\n" + CARRIES, actions: [["Check and attach bank statements", { kind: "Accent" }]] }) })],
   ["Attaching: the field stays locked", (p, c) => section(c, p, { file: FILE, field: "Disabled", after: (s) => words(s, "Checking which bank statements are stored, and attaching the missing ones… Keep this page open.") })]],
  [["Attaching, unknown outcome", (p, c) => section(c, p, { file: FILE, field: "Disabled", after: (s, inside) => message(inside, s, "Unknown", { title: "The result is not known yet", body: LOST, extra: DO_NOT, actions: CHECK }) })],
   ["Signed out, a save pauses at the first statement", (p, c) => section(c, p, { file: FILE, after: (s, inside) => message(inside, s, "Error", { title: "Paused at the first statement", body: "Statement dated 31 January 2026: Continue with Google first, so there is somewhere to save to. Nothing from this statement was saved. Nothing after it was attempted.", extra: "Choose the file again to resume from what your spreadsheet holds." }) })]],
  [["After the check: it was not saved", (p, c) => {
    message(c, p, "Result", { body: "Your spreadsheet shows this was not saved. You can safely try again. Choose the file again to resume from there." });
    message(c, p, "Result", { body: "Your spreadsheet shows this was not saved. You can safely try again. Choose the file again." });
  }], ["Could not start", (p, c) => {
    message(c, p, "Error", { title: "This cannot be imported", body: "Your spreadsheet could not be read to check which bank statements are stored, so nothing was changed. Try again." });
  }]],
  [["Attached and saved", (p, c) => section(c, p, { file: FILE, after: (s) => words(s, "Done: 4 bank statements attached, 8 months saved to your spreadsheet and checked. The Overview now shows the history your spreadsheet holds.") })],
   ["The section starts closed", (p, c) => {
    instance(p, C["Disclosure row"], { Label: "Import an existing FolioDash JSON history file", Chevron: "Down" }, c.phone ? { ...full, sizingV: "fixed", height: 64 } : full);
  }]],
];
