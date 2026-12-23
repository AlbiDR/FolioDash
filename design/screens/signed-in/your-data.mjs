// Your data, connected (features/account/*, features/expenses/expense-data-tools.tsx). Mock values.
import { frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import * as P from "./parts.mjs";

const PLACES = [
  ["Google Sheet", "Your record lives in your Drive. FolioDash can only access the spreadsheet it created."],
  ["This device", "A local copy helps FolioDash open quickly and can be rebuilt from your Google Sheet."],
  ["On a shared device", "Anyone using this unlocked browser can see your data. Use Forget this device when you finish."],
];

function connected(body, phone) {
  P.para(body, "Manage your connection, saved history and device copy.");
  const c = P.sheet(body, "Your connection", phone);
  P.h(c, "Your connection");
  P.statusLine(c, "color/gain", "Your last Google check completed. Changes are checked automatically while the app is open.");
  const facts = frame(c, { name: "Sheet facts", layout: phone ? "v" : "h", gap: phone ? "space/0" : "space/3", cross: "min" });
  const sheetFact = frame(facts, { name: "Your Google Sheet", layout: "v", gap: "space/1", pad: ["space/2", "space/0"] }); // as a stacked Fact
  text(sheetFact, "Your Google Sheet", "small/regular", "color/muted", { fill: true });
  P.link(sheetFact, "Open in Google Sheets", "Demo", 18);
  for (const [l, v] of [["Statements saved", "248"], ["Last checked against Google", "2 minutes ago"], ["Sheet health", "Healthy: every record passed its checks"]])
    P.fact(facts, l, v, "Stacked");
  P.actions(c, phone, [["Sync now", "Accent", 200]]);
  P.link(c, "Use a different Google account");

  const nav = frame(body, { name: "Sections", layout: "h", gap: "space/2", main: "center" });
  ["Verify", "Organize", "Storage"].forEach((l, i) => instance(nav, C.Button, { Kind: "Secondary", Label: l }, { width: 104, height: 36 }));

  const tools = frame(body, { name: "Tools", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  const v = P.sheet(tools, "Verify your history", phone);
  P.h(v, "Verify your history");
  P.para(v, "Check saved records and compare attached bank statements with your figures. Manual entries have no statement to compare. Your data stays unchanged.");
  P.actions(v, phone, [["Check my history"]]);
  const o = P.sheet(tools, "Organize your spreadsheet", phone);
  P.h(o, "Organize your spreadsheet");
  P.para(o, "Your spreadsheet is maintained automatically. Rebuild its views here when needed.");
  P.hint(o, "Your workbook has 251 tabs. A long history is organized in groups. Google's own limit on tabs is not confirmed here, so keep an eye on this number.");
  P.disclosure(o, "What organizing changes");
  P.actions(o, phone, [["Organize spreadsheet"]]);

  const where = P.group(body, "Where your data lives", "space/3");
  P.h(where, "Where your data lives");
  const cols = frame(where, { name: "Places", layout: phone ? "v" : "h", gap: phone ? "space/3" : "space/4", cross: "min" });
  for (const [name, words] of PLACES) {
    const f = P.group(cols, name);
    P.divider(f);
    text(f, name, "small/semibold", "color/muted", { fill: true });
    P.para(f, words, "color/text");
  }
  instance(where, C["Disclosure row"], { Label: "View checkpoints" }, P.full);
  P.actions(where, phone, [["Forget this device"]]);
  P.disclosure(where, "How staying connected works");
  text(body, "FolioDash build: 3bd393c-dirty · built 2026-12-22 15:13 UTC", "caption/regular", "color/muted", { name: "Build", fill: true });

  const x = P.sheet(body, "Your work expense history", phone);
  P.h(x, "Your work expense history");
  P.para(x, "A separate checked record in the same Google Sheet. Portfolio figures and expense history keep their own recovery coverage.");
  for (const [l, val] of [["Recorded days", "13"], ["Saved entries and corrections", "17"], ["Conflicting days to review", "0"]]) P.fact(x, l, val);
  P.hint(x, "The JSON backup contains private amounts and every saved correction. It can restore expense history into an empty expense store; it does not replace or merge an existing history.");
  P.actions(x, phone, [["Download expense backup", "Secondary", 240]]);
  P.disclosure(x, "Restore an expense backup");
}

// the other sentences the connection card can show, with the button each leaves
function lines(body, phone) {
  for (const [name, color, words, button] of [
    ["Renewing", "color/muted", "Renewing Google access with the account FolioDash remembers…", "Sync now"],
    ["Waiting", "color/muted", "Showing your saved copy. Your next tap renews Google access quietly, then checks for changes.", "Sync now"],
    ["Reconnect", "color/warning", "Google access could not be renewed quietly. Reconnect to check your latest history.", "Reconnect with Google"],
    ["Offline", "color/warning", "Google could not be reached. Showing your saved copy; automatic checks resume when available.", "Sync now"],
    ["Checking", "color/muted", "Showing your saved copy while FolioDash checks Google for changes.", "Sync now"],
  ]) {
    const c = P.sheet(body, "Your connection · " + name, phone);
    P.h(c, "Your connection");
    P.statusLine(c, color, words);
    P.actions(c, phone, [[button, "Accent", 240]]);
  }
}

export const states = [
  { page: "Your data", title: "Connected", draw: connected },
  { page: "Your data", title: "Connection status lines", draw: lines },
];
