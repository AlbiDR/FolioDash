// Your data, connected (features/account/*, features/expenses/expense-data-tools.tsx). Mock values.
import { page, safe } from "../your-data.mjs";
import { text } from "../../file/lib.mjs";
import { adding } from "./market-prices.mjs";
import * as P from "./parts.mjs";

const FINE = { mark: "success", answer: "Yes, saved and checked", more: "Every record passed its checks, 2 minutes ago.", button: "Sync now" };
const connected = (body, phone) => page(body, phone, { safety: FINE });

/** Every task opened, for a sheet that is not in its folder yet. */
const OPEN = {
  "Check my history": (p, phone) => {
    P.para(p, "Checks your saved records and compares attached bank statements with your figures. Manual entries have no statement to compare. Your data stays unchanged.", "color/text");
    P.actions(p, phone, [["Check my history"]]);
  },
  "Organize your data": (p, phone) => {
    P.para(p, "This creates a FolioDash folder in your Google Drive and moves your sheet into it. It stays the same file, with the same link and history. A second file, FolioDash statements, is added with a readable copy of each of your 248 bank statements. From then on, a backup is made every week.", "color/text");
    P.disclosure(p, "What organizing changes");
    P.para(p, "Your sheet still has 248 tabs of bank statements. Once your statement archive holds the same pages, they can go. Any tab you changed stays.", "color/text");
    text(p, "Remove the 248 old bank tabs too?", "small/semibold", "color/text", { fill: true });
    P.yesNo(p, phone);
    P.hint(p, "They stay unless you choose Yes.");
    P.actions(p, phone, [["Organize your data", "Accent"]]);
  },
  Backups: (p) => {
    P.para(p, "There are no backups yet. They begin when your sheet is in its folder, which Organize your data does.", "color/text");
  },
  "Market prices": (p, phone) => adding(p, phone, { w: phone ? 326 : 544 }),
  "Work expenses backup": (p, phone) => {
    P.para(p, "Your work expenses are a separate checked record in the same Google Sheet, with a backup of their own.", "color/text");
    const facts = P.group(p, "Facts", "space/0");
    const rows = [["Recorded days", "340"], ["Saved entries and corrections", "344"], ["Conflicting days to review", "0"]].map(([l, v]) => P.fact(facts, l, v));
    P.fix(rows.at(-1), { name: "Divider" }, { visible: false }); // a line between rows, none after the last
    P.hint(p, "The JSON backup contains private amounts and every saved correction. It can restore expense history into an empty expense store; it does not replace or merge an existing history.");
    P.actions(p, phone, [["Download expense backup", "Secondary", 240]]);
    P.disclosure(p, "Restore an expense backup");
  },
  "Use a different Google account": (p, phone) => {
    P.para(p, "This first removes the saved copy, any unfinished import or typed statement and Google access from this device, even if you then close Google's window. Your Google Sheet is not touched. Each account has its own.", "color/text");
    P.actions(p, phone, [["Use a different Google account", "Secondary", 260]]);
  },
};
const opened = (body, phone) => page(body, phone, { safety: FINE, place: { inFolder: false }, tasks: { todo: ["Organize your data"], open: OPEN } });

// every other answer to the first question, with the button each leaves
const COPY = "You are seeing the copy on this device.", KEPT = "The copy on this device is unchanged.";
const ANSWERS = [
  ["Reconnect", "info", "Yes, as of 3 hours ago", COPY + " Reconnect to look for anything newer.", "Reconnect with Google"],
  ["Waiting", "info", "Yes, as of 3 hours ago", COPY + " Your next tap renews Google access, then looks for anything newer."],
  ["Renewing", "info", "Yes, as of 3 hours ago", "Renewing Google access with the account FolioDash remembers."],
  ["Offline", "info", "Yes, as of 3 hours ago", "Google cannot be reached. You are seeing the copy on this device; checks resume by themselves."],
  ["Checking", "info", "Yes, as of 3 hours ago", "You are seeing the copy on this device while FolioDash looks for anything newer."],
  ["Lost", "warning", "Your sheet needs restoring", "Google cannot open it. This device still has 248 statements, and nothing is written until you agree.", "See how to restore it"],
  ["Damaged", "warning", "Your sheet needs attention", "Some of its records failed their checks. " + KEPT],
  ["Newer version", "warning", "FolioDash needs an update", "Your sheet was saved by a newer version. " + KEPT],
  ["Another file", "warning", "This is not a FolioDash sheet", "The sheet Google opened does not hold your records. " + KEPT],
];
function answers(body, phone) {
  for (const [name, mark, answer, more, button = "Sync now"] of ANSWERS) {
    const state = P.group(body, "State: " + name, "space/2");
    text(state, name, "caption/semibold", "color/muted", { name: "Caption", fill: true }); // a note to the reader, not app wording
    safe(state, phone, { mark, answer, more, button });
  }
}

export const states = [
  { page: "Your data", title: "Connected", draw: connected },
  { page: "Your data", title: "Every task opened, one to do", draw: opened },
  { page: "Your data", title: "Is my data safe: every other answer", draw: answers },
];
