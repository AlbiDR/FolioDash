// Your data, connected (features/account/*, features/expenses/expense-data-tools.tsx). Mock values.
import { add, ref, frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import { intro, statusLine, places, checkpoints, demoMode, build } from "../your-data.mjs";
import * as P from "./parts.mjs";

/** A card's own sentence. As in the app, no word stands alone on the last line. */
const lead = (p, words) => P.fix(P.para(p, words), undefined, { wrapStyle: "pretty" });
/** The connection card: its sentence, the four facts, one action and the way to another account. */
function connection(body, phone, { color, words, checked, health, button = "Sync now" }) {
  const c = P.sheet(body, "Your connection", phone);
  P.h(c, "Your connection");
  statusLine(c, color, words);
  const facts = frame(c, { name: "Sheet facts", layout: phone ? "v" : "h", gap: phone ? "space/0" : "space/3", cross: "min" });
  const sheetFact = frame(facts, { name: "Your Google Sheet", layout: "v", gap: "space/1", pad: ["space/2", "space/0"] }); // as a stacked Fact
  text(sheetFact, "Your Google Sheet", "small/regular", "color/muted", { fill: true });
  P.link(sheetFact, "Open in Google Sheets", "Demo", 18);
  for (const [l, v] of [["Statements saved", "248"], ["Last checked against Google", checked]]) P.fact(facts, l, v, "Stacked");
  P.fix(P.fact(facts, "Sheet health", health, "Stacked"), { name: "Value", type: "TEXT" }, { wrapStyle: "pretty" });
  P.actions(c, phone, [[button, "Accent", 240]]); // wide enough for the longest label it can carry
  P.link(c, "Use a different Google account");
}

function connected(body, phone) {
  intro(body);
  connection(body, phone, { color: "color/gain", words: "Your last Google check completed. Changes are checked automatically while the app is open.",
    checked: "2 minutes ago", health: "Healthy: every record passed its checks" });

  instance(phone ? body : frame(body, { name: "Tabs", layout: "h", main: "center" }), C["Data tabs"], {}, phone ? P.full : {});

  const tools = frame(body, { name: "Tools", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  const v = P.sheet(tools, "Verify your history", phone);
  const words = P.group(v, "Words", "space/3");
  P.h(words, "Verify your history");
  lead(words, "Check saved records and compare attached bank statements with your figures. Manual entries have no statement to compare. Your data stays unchanged.");
  P.actions(v, phone, [["Check my history"]]);
  const o = P.sheet(tools, "Organize your data", phone);
  P.h(o, "Organize your data");
  lead(o, "Your spreadsheet is maintained automatically. Rebuild its views here when needed.");
  P.hint(o, "Your workbook has 251 tabs. A long history is organized in groups. Google's own limit on tabs is not confirmed here, so keep an eye on this number.");
  P.disclosure(o, "What organizing changes");
  P.actions(o, phone, [["Organize your data"]]);
  if (!phone) add("node.set", { ids: [v, o, words].map(ref), sizingV: "fill" }); // side by side: one height, both buttons on one line

  const where = places(body, phone, true);
  // under the words about a shared device, which is what the button is for: the third of three columns
  const forget = phone ? where : frame(where, { name: "Forget", layout: "h", main: "max" });
  P.actions(phone ? forget : frame(forget, { name: "Third column", layout: "v", w: 352, sizingH: "fixed" }), phone, [["Forget this device"]]);
  const ways = P.group(where, "Rows", "space/2");
  checkpoints(ways);
  P.disclosure(ways, "How staying connected works");

  const x = P.sheet(body, "Your work expense history", phone);
  P.h(x, "Your work expense history");
  lead(x, "A separate checked record in the same Google Sheet. Portfolio figures and expense history keep their own recovery coverage.");
  const facts = P.group(x, "Facts", "space/0");
  const rows = [["Recorded days", "13"], ["Saved entries and corrections", "17"], ["Conflicting days to review", "0"]].map(([l, val]) => P.fact(facts, l, val));
  P.fix(rows.at(-1), { name: "Divider" }, { visible: false }); // a line between rows, none after the last
  P.hint(x, "The JSON backup contains private amounts and every saved correction. It can restore expense history into an empty expense store; it does not replace or merge an existing history.");
  P.actions(x, phone, [["Download expense backup", "Secondary", 240]]);
  P.disclosure(x, "Restore an expense backup");
  demoMode(body, phone);
  build(body); // the last line of the screen
}

// the other sentences the connection card can show, with the button each leaves. None has checked Google in this visit yet.
const SAVED = { checked: "3 hours ago", health: "Not checked in this visit" };
const STATES = [
  ["Renewing", "color/muted", "Renewing Google access with the account FolioDash remembers…"],
  ["Waiting", "color/muted", "Showing your saved copy. Your next tap renews Google access quietly, then checks for changes."],
  ["Reconnect", "color/warning", "Google access could not be renewed quietly. Reconnect to check your latest history.", "Reconnect with Google"],
  ["Offline", "color/warning", "Google could not be reached. Showing your saved copy; automatic checks resume when available."],
  ["Checking", "color/muted", "Showing your saved copy while FolioDash checks Google for changes."],
];
function lines(body, phone) {
  for (const [name, color, words, button] of STATES) {
    const state = P.group(body, "State: " + name, "space/2");
    text(state, name, "caption/semibold", "color/muted", { name: "Caption", fill: true }); // a note to the reader, not app wording
    connection(state, phone, { color, words, button, ...SAVED });
  }
}

export const states = [
  { page: "Your data", title: "Connected", draw: connected },
  { page: "Your data", title: "Connection status lines", draw: lines },
];
