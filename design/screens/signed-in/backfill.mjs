// Add earlier history (backfill-*.tsx). Mock values: one month before the first saved statement.
import { add, ref, frame, text, instance } from "../../file/lib.mjs";
import { C } from "../../parts/components.mjs";
import * as P from "./parts.mjs";
import { head } from "./import.mjs";
import { questions, FUNDS } from "./review.mjs";

const stage = (step, inner) => (body, phone) => {
  P.h(body, "Add earlier history");
  P.trail(body, step);
  const s = P.sheet(body, "Add an earlier statement", phone);
  P.h(s, "Add an earlier statement");
  P.para(s, "Enter the earlier values and review the money movements up to your first saved month. Nothing changes until you confirm.");
  inner(s, phone);
  P.link(s, "Back to adding a statement");
};
function method(s, phone, chosen) {
  text(s, "How would you like to add this month?", "small/semibold", "color/text", { fill: true });
  P.radios(s, phone, ["Enter manually", "Import a bank statement"], chosen);
}
// the months before the first saved one have their own values and net invested
const EARLY = ["18.420,00€", "8.910,00€", "4.180,00€"].map((value, i) => ({ ...FUNDS[i], value, net: ["18.000,00€", "9.000,00€", "4.000,00€"][i] }));
const FIRST = ["19.640,00€", "8.705,00€", "4.230,00€"].map((value, i) => ({ ...EARLY[i], value }));
const half = (phone) => (phone ? {} : { sizingH: "fixed", w: 320 });
function valuesManual(s, phone) {
  method(s, phone, 0);
  P.field(s, "Valuation date", "15 December 2021", { box: half(phone) });
  const row = frame(s, { name: "Funds", layout: phone ? "v" : "h", gap: "space/3", cross: "min" });
  [["Global Equity", "XSDEMOEQ0008", "18.420,00"], ["Euro Bonds", "XSDEMOBD0006", "8.910,00"], ["Gold", "XSDEMOGD0001", "4.180,00"]].forEach(([name, isin, value], i) => {
    const c = frame(row, { name: "Fund " + (i + 1), layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
    text(c, `Fund ${i + 1}`, "body/semibold", "color/text", { fill: true });
    P.field(c, "Fund name", name);
    P.field(c, "ISIN", isin, { help: "The fund's 12-character code" });
    P.field(c, "Value (EUR)", value);
    P.link(c, "Remove fund");
  });
  P.actions(s, phone, [["Add another fund"], ["Review this month", "Accent"]]);
}
function valuesFile(s, phone) {
  method(s, phone, 1);
  const f = P.group(s, "Bank statement (.xlsx)");
  text(f, "Bank statement (.xlsx)", "small/semibold", "color/text");
  const file = instance(f, C["File field"], {}, phone ? P.full : { width: 420 });
  P.fix(file, { name: "File name" }, { characters: "demo-december-2021.xlsx" });
  P.hint(f, "Statement ready: Il Mio Patrimonio");
  P.field(s, "Valuation date", "15 December 2021", { box: half(phone) });
  P.actions(s, phone, [["Review this month", "Accent"]]);
}
function opening(s, phone) {
  P.link(s, "Back to values");
  questions(s, phone, { mode: "opening", date: "15 December 2021", review: true, funds: EARLY, openings: ["18.000,00", "9.000,00", "4.000,00"], total: "31.000,00€" });
}
function more(s, phone) {
  P.h(s, "Earlier month reviewed", "body/semibold");
  P.para(s, "Add any other earlier months in date order, or review the connection to your saved history.");
  P.actions(s, phone, [["Add another earlier month", "Secondary", 260], ["Review movements to first saved month", "Accent", 340]]);
}
function boundary(s, phone) {
  P.link(s, "Back to earlier months");
  P.para(s, "Now review what happened between the earlier statement and 15 January 2022.", "color/text");
  questions(s, phone, { mode: "answered", date: "15 January 2022", since: "15 December 2021", review: true, funds: FIRST, after: ["18.500,00€", "8.750,00€", "4.000,00€"], total: "31.000,00€", totalAfter: "31.250,00€" });
}
const CHANGES = [["15 January 2022", "30.500,00€", "31.250,00€", "+2.110,40€", "+1.360,40€"], ["26 January 2022", "33.550,00€", "34.300,00€", "+3.628,43€", "+2.878,43€"]];
const COLS = ["Net invested before", "Net invested after", "Gain before", "Gain after"];
function preview(s, phone) {
  P.link(s, "Back to movements");
  P.h(s, "Review changes before saving", "body/semibold");
  P.para(s, "Saved fund values stay the same. Net invested and gains may change when the earlier movements are included.");
  if (phone) for (const [month, ...v] of CHANGES) {
    // the app scrolls this table sideways on a phone; drawn as one block per month
    P.divider(s);
    text(s, month, "small/semibold", "color/text", { fill: true });
    COLS.forEach((c, i) => P.fact(s, c, v[i]));
  } else {
    const t = P.group(s, "Changes by month", "space/0");
    for (const [i, r] of [["Month", ...COLS], ...CHANGES].entries()) {
      const line = frame(t, { name: "Row", layout: "h", gap: "space/2", pad: ["space/2", "space/0"] });
      r.forEach((c, j) => text(line, c, i ? (j ? "small/regular" : "small/semibold") : "caption/semibold", i ? "color/text" : "color/muted", { fill: true, ...(j ? { align: "right" } : {}) }));
      P.divider(t);
    }
  }
  for (const [month] of CHANGES) P.disclosure(s, `Fund changes for ${month}`);
  P.para(s, "Your previous history and attached bank statements remain available for recovery. Restoring them later replaces the current history, so review any later changes first.");
  P.para(s, "This update changes the spreadsheet's record format. Update FolioDash on your other devices before using them again; older versions may report a spreadsheet problem and cannot safely work with the new history.");
  P.actions(s, phone, [["Confirm and save earlier statement", "Accent", 320]]);
}
function done(s, phone) {
  P.message(s, "success", { body: ["Saved to your spreadsheet and checked."],
    consent: ["I understand this restores the previous history and may remove later changes.", "No"],
    actions: [["Restore the history from before this change", "Secondary", 360, { Interaction: "Disabled" }]] }, phone);
}

export const states = [
  ["values, by hand", "Values", valuesManual], ["values, from a bank file", "Values", valuesFile], ["starting balances", "Money", opening],
  ["another month", "Money", more], ["money up to the first saved month", "Money", boundary], ["changes before saving", "Money", preview], ["saved", "Done", done],
].map(([title, step, inner]) => ({ page: "Import", title: "Earlier history, " + title, draw: stage(step, inner) }));
