// Your data: what is asked, running and answered on the connected page. Words are features/account/*, features/expenses/
// expense-data-tools.tsx and presentation/save-text.ts, word for word.
import { add, ref, frame, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { safe } from "../your-data.mjs";
import { adding, foot, working } from "../signed-in/market-prices.mjs";
import * as P from "../signed-in/parts.mjs";
import { answers, message, card, button, words, hint, heading, asked, consentCard, fix, full } from "../wrong-kit.mjs";

export const TITLE = "Restore the previous history";
export const PREVIOUS = "Restore the portfolio and bank statements from before the most recent earlier-history insertion. Changes made since then will no longer appear in the current portfolio. Work expenses are not changed.";
function waiting(c, p, busy) {
  const s = card(c, p, TITLE);
  heading(s, TITLE);
  words(s, PREVIOUS);
  words(s, "A previous history change needs checking before another portfolio save.");
  button(c, s, busy ? "Checking…" : "Check what happened", { state: busy ? "Busy" : "Rest" });
}

const SHEET = "Restore your Google Sheet";
/** Restoring the device's copy, into a new sheet or, when `empty`, back into the one that lost its rows. */
export const restore = (c, p, { empty = false, expenses = true, state = "Rest" } = {}) => consentCard(c, p, { title: SHEET, to: "Checkpoints screen", state,
  subtitle: `${empty ? "Your sheet is empty." : "Your sheet cannot be opened."} This device still has 12 statements.`,
  body: `Restoring writes the copy on this device ${empty ? "back into your empty Google Sheet" : "into a new Google Sheet"}, then reads it back and checks it. The portfolio copy holds figures but not original bank statements, so those statements need to be imported again. `
    + (expenses ? "The saved expense correction history on this device is also recovered into a replacement workbook; existing expense records are preserved." : "This device has no saved expense correction history to restore. Downloaded expense backups are restored separately, under Work expenses backup.")
    + " Checkpoints are not restored into a replacement workbook: this device keeps them, read only, on the Checkpoints screen.",
  label: "Restore from this device",
  ask: { question: "Restore your Google Sheet from this device?", detail: `12 statements are written into ${empty ? "your empty Google Sheet" : "a new Google Sheet"}.`, yes: "Yes, restore it", keep: "Not now", busy: "Restoring and checking…" } });

/** The Backups row, opened: the way back first, then how they are made. */
function backups(c, p, chosen = "Choose a backup", after = () => {}) {
  const s = card(c, p, "Backups");
  heading(s, "Backups");
  words(s, "The last backup is from 26 December 2026, with 248 statements.");
  const pick = (label, Value, hinted) => {
    const f = frame(s, { name: label, layout: "v", gap: "space/1" });
    words(f, label, "small/semibold");
    instance(f, C["Select field"], { Value }, full);
    if (hinted) hint(f, hinted);
  };
  pick("Go back to", chosen);
  after(s);
  pick("Make one", "Every week", "One is always made before you replace or delete a statement.");
  pick("Keep", "The last 8", "Older ones go to your Google Drive trash.");
}

/** The Market prices row, opened. */
function prices(c, p, draw) {
  const s = card(c, p, "Market prices");
  heading(s, "Market prices");
  draw(s);
}

const FILE = "foliodash-work-expenses.json";
const COUNTS = "42 recorded days, 47 saved entries and corrections, 0 conflicting days requiring review.";
/** The opened row, its file field, then whatever the chosen file brought. */
function backup(c, p, { file, field = "Rest", after = () => {} } = {}) {
  const s = card(c, p, "Restore an expense backup");
  instance(s, C["Disclosure row"], { Label: "Restore an expense backup", Chevron: "Up" }, full);
  words(s, "Choose a FolioDash expense backup to check it first. Selecting a file does not write to Google. Restore requires your confirmation and preserves portfolio data.");
  const f = frame(s, { name: "Expense backup", layout: "v", gap: "space/1" });
  words(f, "Expense backup (JSON)", "small/semibold");
  const pick = instance(f, C["File field"], { Chosen: file ? "Yes" : "No", Interaction: field }, full);
  if (file) fix(pick, { name: "File name", type: "TEXT" }, { characters: file });
  after(s);
}
const original = (c, s) => button(c, s, "Check original recovery or save");
const INTO = { question: "Restore this history into your empty expense record? Your portfolio is not changed.", yes: "Yes, restore it", keep: "Not now", busy: "Restoring…" };
/** What the backup holds. state: "Rest" or "Disabled" for its button, "Asked" or "Busy" for the question in its place. */
const counted = (c, s, state = "Rest", extra) => message(c, s, "Result", state === "Asked" || state === "Busy"
  ? { body: COUNTS, extra: INTO.question, actions: asked(INTO, state === "Busy") }
  : { body: COUNTS, ...(extra ? { extra } : {}), actions: [["Restore expense history", { kind: "Accent", state }]] });
const stay = "Your selected backup stays here.";

const VERIFIED = "Replayed 12 of 12 months exactly from attached bank statements.";
const NO_SOURCE = (n) => `${n} months have no attached bank statement. This can happen with manual entry, older entries or a device-copy restoration. Those months cannot be replayed from a bank document; the saved records still pass validation.`;
const REBUILT = "The portfolio summary and any enabled work expenses view were rebuilt, formatted and ordered. Saved records were preserved.";

export const yourData = [
  [["A previous history change needs checking", (p, c) => waiting(c, p)],
   ["While it is checked", (p, c) => waiting(c, p, true)]],
  [["After the check: every answer", (p, c) => {
    message(c, p, "Success", { title: "History change confirmed", body: "Saved to your spreadsheet and checked." });
    message(c, p, "Error", { title: "History not restored", body: "Your spreadsheet shows this was not restored. You can safely try again." });
    message(c, p, "Unknown", { title: "Restored, but not reloaded", body: "This was restored in your spreadsheet, but could not be read back. Do not restore it again. Check again before continuing." });
  }], ["The check could not run", (p, c) => message(c, p, "Unknown", { title: "The result is not known yet", body: "The spreadsheet could not be checked. Nothing more was sent. Try checking again shortly." })]],
  [["Restoring into a new Google Sheet, with an expense history", (p, c) => restore(c, p)],
   ["The same, asked, with no expense history on this device", (p, c) => restore(c, p, { expenses: false, state: "Asked" })]],
  [["Restoring, running", (p, c) => restore(c, p, { state: "Busy" })],
   ["What the restore answered", (p, c) => {
    message(c, p, "Success", { title: "Your spreadsheet was restored", body: "Everything saved on this device was written back, then read back and checked. Your checkpoints were not restored. They stay on this device, read only, on the Checkpoints screen." });
    message(c, p, "Error", { title: "Could not restore", body: "The spreadsheet could not be restored. Nothing on this device was changed." });
  }]],
  [["Expense backup, opened", (p, c) => backup(c, p)],
   ["A backup chosen and checked", (p, c) => {
    backup(c, p, { file: FILE, after: (s) => counted(c, s, "Asked") });
    message(c, p, "Info", { body: "Backup checked. Review what it holds before you restore it." });
  }]],
  [["Restoring the backup", (p, c) => {
    backup(c, p, { file: FILE, field: "Disabled", after: (s) => {
      counted(c, s, "Busy");
      words(s, "Restoring your expense records and checking the result…"); // a plain line in the app, not a notice
    } });
  }], ["A result nobody knows: check it first", (p, c) => {
    backup(c, p, { file: FILE, field: "Disabled", after: (s) => {
      // the yes is spent once the attempt ends, whatever came of it
      counted(c, s, "Disabled", "Check the original operation below before starting another restore.");
      original(c, s);
    } });
    message(c, p, "Info", { body: "This may or may not have been restored. Check what happened before trying again. Keep the backup until then." });
  }]],
  [["An earlier save is waiting, with no backup chosen", (p, c) => backup(c, p, { field: "Disabled", after: (s) => original(c, s) })],
   ["Expense records not checked yet", (p, c) => {
    message(c, p, "Warning", { body: "Check your expense records against Google before restoring. " + stay, actions: [["Check expense records"]] });
    message(c, p, "Warning", { body: "Connect to Google and check your expense records before restoring. " + stay, actions: [["Connect and check expense records"]] });
  }]],
  [["What the expense tools answer", (p, c) => {
    for (const s of ["Expense backup downloaded. It includes the complete saved correction history.", "Expense history restored and checked. Your portfolio records were preserved.", "The original operation is confirmed and your expense records are checked.",
      "Google and your expense records are checked. Your chosen backup is still here.", "The backup could not be read. Nothing was changed."]) message(c, p, "Info", { body: s });
  }], ["Check my history: the good answers, and a check that could not run", (p, c) => {
    message(c, p, "Success", { title: "Your whole history can be rebuilt", body: VERIFIED });
    message(c, p, "Success", { title: "What can be checked, matches", body: "Replayed 10 of 12 months exactly from attached bank statements. " + NO_SOURCE(2) });
    message(c, p, "Success", { title: "Saved records are valid", body: NO_SOURCE(12) });
    message(c, p, "Error", { title: "Could not check", body: "Google could not be reached, so nothing was checked." });
  }]],
  [["Check my history and Organize, running", (p, c) => {
    const v = card(c, p, "Check my history");
    heading(v, "Check my history");
    button(c, v, "Checking your history…", { state: "Busy" });
    const o = card(c, p, "Organize your data");
    heading(o, "Organize your data");
    button(c, o, "Organizing your data…", { state: "Busy" });
  }], ["Organize: both answers", (p, c) => {
    message(c, p, "Success", { title: "Your data is organized", body: REBUILT });
    message(c, p, "Error", { title: "Organized; some tabs need review", body: REBUILT + " 3 unrecognized tabs were preserved for review." });
  }]],
  [["Organize also moves an older sheet into its folder", (p, c) => {
    const s = card(c, p, "Organize your data");
    heading(s, "Organize your data");
    hint(s, "This creates a FolioDash folder in your Google Drive and moves your sheet into it. It stays the same file, with the same link and history. A second file, FolioDash statements, is added with a readable copy of each of your 248 bank statements. From then on, a backup is made every week.");
    button(c, s, "Organize your data");
    message(c, p, "Success", { title: "Your data is organized", body: REBUILT + " Your sheet is now in your FolioDash folder in Google Drive. 248 bank statements were added to your statement archive. A backup was made and checked." });
  }], ["The folder: not confirmed, and several found", (p, c) => {
    message(c, p, "Unknown", { title: "Organized. The move to your folder is not confirmed", body: REBUILT + " Google did not confirm that your sheet was moved into its folder. Your records are not affected. Organize again to check and continue." });
    message(c, p, "Unknown", { title: "Two FolioDash folders were found", body: "FolioDash will not guess which one is yours. Choose where your sheet should go." });
    button(c, p, "Use the one from 21 December 2026, 14:05");
    button(c, p, "Use the one from 22 December 2026, 09:30");
  }]],
  [["Two sheets: what each one holds, and the one to use", (p, c) => {
    const s = card(c, p, "You have two FolioDash sheets");
    heading(s, "You have two FolioDash sheets");
    words(s, "Each sheet keeps its own records, so devices that use different sheets show different figures. FolioDash never mixes them and never deletes one.");
    words(s, "On each device, use the sheet that has everything. If each has something the others lack, keep them all until you have added what is missing. Then move the ones you do not need to the trash in Google Drive.");
    words(s, "The sheet this device uses", "small/semibold");
    words(s, "247 statements, the last from 8 December 2026. 40 days of work expenses.", "small/regular", "color/muted");
    words(s, "The sheet made on 3 December 2026", "small/semibold");
    words(s, "248 statements, the last from 15 December 2026. 40 days of work expenses.", "small/regular", "color/muted");
    words(s, "Only in this sheet: 15 December 2026.", "small/regular", "color/muted");
    button(c, s, "Use this sheet");
    message(c, p, "Success", { title: "This device uses the other sheet now", body: "It holds 248 statements, and every record was checked. The sheet you used before is unchanged in Google Drive." });
  }], ["The sheet in use is in the trash", (p, c) => {
    const s = card(c, p, "Your sheet is in the trash");
    heading(s, "Your sheet is in the trash");
    words(s, "The sheet this device uses is in your Google Drive trash, and Google deletes it for good after 30 days. To keep it, take it out of the trash in Google Drive.");
    words(s, "The sheet this device uses", "small/semibold");
    words(s, "248 statements, the last from 15 December 2026. 40 days of work expenses.", "small/regular", "color/muted");
  }]],
  [["The archive: still filling, not confirmed, not complete", (p, c) => {
    hint(p, "3 of 248 statements still to archive. FolioDash adds them by itself.");
    message(c, p, "Unknown", { title: "Organized. The statement archive is not confirmed", body: REBUILT + " Google did not confirm that every statement was archived. Your records are not affected. Organize again to check and continue." });
    message(c, p, "Error", { title: "Organized. The statement archive is not complete", body: REBUILT + " Google refused the request. Check that you allowed FolioDash to create and manage its own spreadsheet. Your portfolio works as usual." });
  }]],
  [["The old bank tabs, chosen to go, and gone", (p, c) => {
    const s = card(c, p, "Organize your data");
    heading(s, "Organize your data");
    words(s, "Your sheet still has 248 tabs of bank statements. Your statement archive holds the same pages, so they can go. Any tab you changed stays.");
    words(s, "Remove the 248 old bank tabs too?", "small/semibold");
    P.yesNo(s, c.phone, "Yes");
    hint(s, "They go only once a backup is made.");
    button(c, s, "Organize your data", { kind: "Accent" });
    message(c, p, "Success", { title: "Your data is organized", body: REBUILT + " A backup was made and checked. 246 old bank tabs were removed. Their pages are in your statement archive. 2 bank tabs stayed: Bank 2023-04-28, Bank 2024-01-31. A tab stays when it was changed, when something else in your sheet uses it, or when the archive has no page for it. You can delete them yourself in Google Sheets." });
  }], ["The old bank tabs: nothing removed, and not confirmed", (p, c) => {
    message(c, p, "Error", { title: "Organized. The old bank tabs are still there", body: REBUILT + " They are removed only once a backup was made, so none was removed." });
    message(c, p, "Unknown", { title: "Organized. The removal is not confirmed", body: REBUILT + " Google did not confirm that the old bank tabs were removed. Your records are not affected. Organize again to check and continue." });
  }]],
  [["Backups, opened", (p, c) => backups(c, p)],
   ["A backup chosen", (p, c) => backups(c, p, "19 December 2026, 247 statements", (s) => {
    words(s, "Anything saved after this backup is not in it, work expenses included. Your current sheet is kept in the Backups folder, so you can go back to it.");
    message(c, s, "Warning", { title: "Replace your sheet with this backup?", body: "The backup of 19 December 2026 takes its place.", actions: asked({ yes: "Yes, replace it", keep: "Keep my sheet" }) });
  })]],
  [["What a restored backup answers", (p, c) => {
    message(c, p, "Success", { title: "Your backup was restored", body: "Your sheet holds 247 statements, and every record was checked. Your other devices follow by themselves." });
    message(c, p, "Error", { title: "Not restored", body: "Google could not be reached. Your sheet was not changed." });
    message(c, p, "Unknown", { title: "The restore is not confirmed", body: "Google did not say whether it was finished. Sync first: FolioDash then opens the right sheet. Do not restore again before that." });
  }], ["No backup: one that was due, and one before a change", (p, c) => {
    message(c, p, "Warning", { title: "The newest backup is missing", body: "Google refused it. Your Google Drive may be full, or FolioDash may need you to reconnect. Your records and your older backups are not affected.", actions: [["Back up now"]] });
    message(c, p, "Error", { title: "Not saved", body: "FolioDash could not make a backup first, so nothing was changed. If you try again and there is still no backup, the change goes ahead without one." });
  }]],
  [["Market prices: something else pasted", (p, c) => prices(c, p, (s) => adding(s, c.phone, { typed: "my eodhd password", wrong: true }))],
   ["The key is tried at once", (p, c) => prices(c, p, (s) => adding(s, c.phone, { typed: "a1b2c3d4e5f6.12345678", busy: true }))]],
  [["Prices arrive, fund by fund", (p, c) => prices(c, p, (s) => working(s, c.phone, { filling: 5 }))],
   ["Market prices, on", (p, c) => prices(c, p, (s) => working(s, c.phone))]],
  [["One fund is left out", (p, c) => prices(c, p, (s) => working(s, c.phone, { out: "Gold", more: () => message({ ...c, width: c.width - (c.phone ? 24 : 48) }, s, "Info", { title: "Gold is left out", body: "Its published prices are not the ones on your statements. Its days stay estimated." }) }))],
   ["Turning them off asks first", (p, c) => {
    prices(c, p, (s) => {
      words(s, "Turn off market prices? Your key is removed from your Google Drive. The prices you have are kept, and your figures go back to your last statement.");
      answers(c, s, asked({ yes: "Yes, turn them off", keep: "Keep them on" }));
    });
    message(c, p, "Error", { title: "Market prices are still on", body: "Google did not confirm that your key was removed. Try again shortly." });
  }]],
  [["No price came back", (p, c) => prices(c, p, (s) => {
    message({ ...c, width: c.width - (c.phone ? 24 : 48) }, s, "Warning", { title: "No prices came back", body: "The key may be wrong, or EODHD may not be answering right now.", actions: [["Try again", { kind: "Accent" }], ["Use another key", {}]] });
    foot(s);
  })], ["What else can stop them", (p, c) => {
    message(c, p, "Warning", { title: "Google could not be reached", body: "The prices could not be updated. The prices you have are kept.", actions: [["Try again", { kind: "Accent" }]] });
    message(c, p, "Warning", { title: "The prices file was changed", body: "FolioDash does not recognize something in \"FolioDash market prices\" in your Google Drive, so it left the file as it is. Undo that change, or delete the file and add your key again.", actions: [["Try again", { kind: "Accent" }]] });
    hint(p, "Today's free requests are used up. The rest arrives tomorrow, or the next day you open FolioDash.");
    hint(p, "Gold joins once one of its statements confirms its prices.");
  }]],
  [["What organizing changes, opened", (p, c) => {
    const s = card(c, p, "Organize your data");
    instance(s, C["Disclosure row"], { Label: "What organizing changes", Chevron: "Up" }, full);
    hint(s, "Tabs are ordered: portfolio, work expenses, bank statements if your sheet has them, then your other tabs and hidden records. Unrecognized or edited tabs are preserved for review. Financial records and exact imported sources are kept. Statements missing from your archive are added to it, and no page of it is removed. New statements go to the archive only. Old bank tabs stay in your sheet until you choose to remove them.");
  }], ["How staying connected works, opened", (p, c) => {
    const s = card(c, p, "How staying connected works");
    heading(s, "How staying connected works"); // a panel above the page
    const about = "FolioDash stays connected on this device until you choose Forget this device. Google's access lasts an hour, so it is renewed quietly on your next tap, using the account it remembers; if Google still has your session, nothing needs choosing. Changes are checked when you return, reconnect to the internet and every minute while visible. Finish or discard an edited draft before automatic checks resume. ", policy = "Privacy policy";
    // the link ends the paragraph, so it is a run of the same text in the Legal link's look
    add("text.style", { id: ref(hint(s, about + policy)), start: about.length, end: about.length + policy.length, textDecoration: "underline" });
  }]],
  [["Unfinished rows in the sheet", (p, c) => {
    safe(p, c.phone, { mark: "success", answer: "Yes, saved and checked", more: "Every record passed its checks, 2 minutes ago. 2 unfinished rows are left out.", button: "Sync now", counts: ["12", "340"] });
  }], ["A failed action offers the way back in", (p, c) => {
    message(c, p, "Error", { title: "Could not reach your Google Sheet", body: "The browser could not reach Google. Check your connection and try again. Your saved copy was not changed." });
    button(c, p, "Reconnect with Google");
  }]],
];
