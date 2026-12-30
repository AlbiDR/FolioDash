// Components first drawn for one page: Expenses, Activity, Import, Fund, Month by month, Your data and the popups.
import { add, ref, frame, text, rect, line, icon, instance, mark as statusMark, decorate } from "../file/lib.mjs";
import { control, STATES } from "../system/states.mjs";
import { current, months } from "../system/data.mjs";
import { C, each, single, set, prop, optional, box, centered, deepCard, stratum, deepHead } from "./kit.mjs";
import { chosenControl } from "./expense-states.mjs";

export function expenseParts(track) {
  track("Expense tabs", ["Year", "Categories", "Record"], 0, "Tab", 296);

  // the whole box is the field. Hidden: the mask in the amount's place, and a press shows the amounts again
  const al = [], av = [], ae = [];
  const AMOUNT = STATES.filter((s) => s !== "Pressed").concat("Invalid");
  set("Amount field", [["Empty", AMOUNT], ["Typed", AMOUNT], ["Hidden", AMOUNT.slice(0, 4)]].flatMap(([content, states]) => states.map((state) => {
    const wrong = content === "Typed" && state === "Invalid"; // only the wrong box grows, for its words; label and amount keep the height of the fields beside it
    const f = control(null, "field", state, { name: `Content=${content}, Interaction=${state}`, w: 148, ...(wrong ? {} : { h: 76 }), layout: "v", main: "spaceBetween", gap: "space/2", pad: ["space/2", "space/2-5"], radius: "shape/md" }); // the € sits on the floor, so a row of fields lines up whatever the labels do
    const held = wrong ? frame(f, { name: "Resting height", h: 60, layout: "v", main: "spaceBetween", gap: "space/2" }) : f;
    al.push(text(held, "Outbound commute", "caption/semibold", "color/muted", { name: "Label", fill: true }));
    if (content === "Empty") { text(f, "€", "small/regular", "color/muted", { name: "Unit", align: "right", fill: true }); return f; }
    const figure = frame(held, { name: "Figure", layout: "h", gap: "space/1" });
    const amount = text(figure, content === "Typed" ? "2,40" : "••••", "small/regular", "color/text", { name: "Amount", fill: true });
    if (content === "Typed") av.push(amount);
    text(figure, "€", "small/regular", "color/muted", { name: "Unit" });
    if (wrong) ae.push(text(f, "Use a non-negative amount, for example 12,50.", "caption/regular", "color/loss", { name: "Error", fill: true }));
    return f;
  })), 5);
  prop("Label", al); prop("Amount", av); prop("Error", ae);

  const sv = [];
  set("Select field", STATES.filter((s) => s !== "Pressed").map((state) => { // a field takes the focus instead of sinking
    const f = control(null, "field", state, { name: "Interaction=" + state, w: 240, h: 48, layout: "h", main: "spaceBetween", gap: "space/2", pad: ["space/0", "space/3"], radius: "shape/md" });
    sv.push(text(f, "All months in 2026", "small/regular", "color/text", { name: "Value" }));
    icon(f, "chevron-down", "size/icon-small", "color/muted");
    return f;
  }), 4);
  prop("Value", sv);

  const cl = [];
  set("Checkbox", each(["No", "Yes"]).map(([on, state]) => {
    const f = control(null, "flat", state, { name: `Checked=${on}, Interaction=${state}`, layout: "h", sizingH: "hug", h: 40, gap: "space/2", pad: ["space/0", "space/2"], radius: "shape/sm" });
    const tick = frame(f, { name: "Box", w: 20, h: 20, ...centered, radius: "shape/xs", ...(on === "Yes" ? { fill: "color/accent" } : box) });
    if (on === "Yes") icon(tick, "check", "size/icon-small", "color/on-accent");
    cl.push(text(f, "Remember this choice", "small/regular", "color/text", { name: "Label" }));
    return f;
  }));
  prop("Label", cl);

  // one of several that can be picked: flat in the track until it is, then raised like a chosen segment, with its tick
  const pickNames = [], pickFigures = [], pickKeys = [];
  set("Pick", each(["No", "Yes"]).map(([on, state]) => {
    const chosen = on === "Yes";
    const f = control(null, chosen ? "surface" : "flat", state, { name: `Picked=${on}, Interaction=${state}`, w: 184, h: 48, layout: "h", gap: "space/2", pad: ["space/1", "space/2"], cross: "center", radius: "shape/sm" });
    if (chosen && state === "Rest") add("node.set", { ids: [ref(f)], stroke: { $var: "edge/control" } });
    rect(f, { name: "Swatch", fill: "fund/1", w: 10, h: 10, radius: "shape/xs" });
    // the line of a chart, or its checkpoints, in place of the swatch
    const diamond = line(f, "Key diamond", "M4 0 L8 4 L4 8 L0 4 Z", "color/checkpoint", 1);
    add("node.set", { ids: [ref(diamond)], fill: { $var: "color/checkpoint" } });
    pickKeys.push(line(f, "Key line", "M0 0 L14 0", "fund/1", 2), diamond);
    pickNames.push(text(f, "Global Equity", chosen ? "small/semibold" : "small/regular", chosen ? "color/accent" : "color/muted", { name: "Label", fill: true }));
    pickFigures.push(text(f, "25˙185,81€", "small/regular", "color/text", { name: "Figure" }));
    const tick = frame(f, { name: "Tick", w: 14, h: 14, ...centered });
    if (chosen) icon(tick, "check", "size/icon-small", "color/accent");
    return f;
  }));
  add("node.set", { ids: pickKeys.map(ref), visible: false });
  prop("Label", pickNames); prop("Figure", pickFigures); optional("Has figure", pickFigures);

  // a status is a dot and its words; the dot is hollow when nothing was saved
  const stl = [];
  set("Status", [["Recorded", "status-done"], ["Not entered", "status-open"], ["Needs review", "status-review"], ["Note", "status-idle"], ["New", "status-new"]].map(([kind, shape]) => {
    const f = frame(null, { name: "Kind=" + kind, layout: "h", sizingH: "hug", gap: "space/1" });
    statusMark(f, shape);
    stl.push(text(f, { Note: "Estimate", Recorded: "Complete", "Needs review": "Incomplete" }[kind] ?? kind, "caption/regular", kind === "Needs review" ? "color/warning" : "color/muted", { name: "Label" }));
    return f;
  }), 5);
  prop("Label", stl);

  // one thing a person can do: flat on its card, so only its answer to a pointer has a surface, 8px past the words
  const taskNames = [], taskWords = [], taskMarks = [];
  set("Task row", each([["Right", "chevron"], ["Down", "chevron-down"], ["Up", "chevron-up"]]).map(([[way, glyph], state]) => {
    const f = control(null, "flat", state, { name: `Chevron=${way}, Interaction=${state}`, w: 358, layout: "h", gap: "space/3", pad: ["space/2-5", "space/2"], cross: "center", radius: "shape/md" });
    const words = frame(f, { name: "Words", layout: "v", gap: "space/1", sizingH: "fill" });
    const head = frame(words, { name: "Name line", layout: "h", gap: "space/2", cross: "center" });
    taskNames.push(text(head, "Organize your data", "small/semibold", "color/text", { name: "Name" }));
    taskMarks.push(instance(head, C.Status, { Kind: "Needs review", Label: "To do" })); // only while the task waits on the person
    taskWords.push(text(words, "Put your files back in order", "small/regular", "color/muted", { name: "Description", fill: true }));
    icon(f, glyph, "size/icon-small", "color/muted");
    return f;
  }));
  prop("Name", taskNames); prop("Description", taskWords);
  add("node.set", { ids: taskMarks.map(ref), visible: false });

  // one saved day, tappable: the week list on desktop and every record list. The day open in the editor is tinted and flat
  const day = (open, state, o) => (open === "Yes" ? chosenControl(state, o) : control(null, "surface", state, o));
  const dd = [], da = [];
  set("Day row", each(["No", "Yes"]).map(([open, state]) => {
    const f = day(open, state, { name: `Open=${open}, Interaction=${state}`, w: 296, layout: "h", gap: "space/2", pad: ["space/2", "space/3"], cross: "center", radius: "shape/md" });
    const l = frame(f, { name: "Day", layout: "v", gap: "space/1", sizingH: "fill" });
    dd.push(text(l, "17 November 2026", "small/semibold", "color/text", { name: "Date" }));
    instance(l, C.Status, { Kind: "Recorded", Label: "Complete" });
    da.push(text(f, "11,80€", "small/semibold", "color/text", { name: "Amount" }));
    icon(f, "chevron", "size/icon-small", "color/muted");
    return f;
  }));
  prop("Date", dd); prop("Amount", da);

  // on a phone the word is dropped, so the mark says it
  const tn = [], tm = [], ta = [];
  const MARK = { Recorded: "status-done", "Not entered": "status-open", "Needs review": "status-review", "Not checked": "status-idle" };
  set("Day tile", ["No", "Yes"].flatMap((open) => each(Object.keys(MARK)).map(([kind, state]) => {
    const f = day(open, state, { name: `Open=${open}, Status=${kind}, Interaction=${state}`, w: 56, layout: "v", cross: "center", gap: "space/1", pad: ["space/2", "space/0"], radius: "shape/md" });
    tn.push(text(f, "Mon", "caption/regular", "color/muted", { name: "Weekday" }));
    tm.push(text(f, "16", "lead/semibold", "color/text", { name: "Day" }));
    statusMark(f, MARK[kind]);
    ta.push(text(f, "12,05€", "caption/regular", "color/muted", { name: "Amount" }));
    return f;
  })));
  prop("Weekday", tn); prop("Day", tm); prop("Amount", ta);

  const at = [];
  set("Attention row", STATES.map((state) => {
    const f = control(null, "surface", state, { name: "Interaction=" + state, w: 296, h: 48, layout: "h", main: "spaceBetween", pad: ["space/0", "space/2-5"], radius: "shape/md" });
    add("node.set", { ids: [ref(f)], fill: { $var: "warning/fill" } });
    const words = frame(f, { name: "Words", layout: "h", sizingH: "hug", gap: "space/2", cross: "center" });
    statusMark(words, "status-review");
    at.push(text(words, "Needs attention: 1 day", "small/semibold", "color/warning", { name: "Label" }));
    icon(f, "chevron", "size/icon-small", "color/warning");
    return f;
  }));
  prop("Label", at);

  // the screen's one deep card
  set("Total card", ["Phone", "Desktop"].map((layout) => {
    const wide = layout === "Desktop", f = deepCard(null, "Layout=" + layout, { w: wide ? 360 : 358 });
    const small = (into, s) => text(into, s, "caption/regular", "color/hero-muted", { fill: true });
    const top = stratum(f, 0, wide);
    text(top, "Year total", "lead/semibold", "color/on-hero", { name: "Name" });
    const total = frame(top, { name: "Total", layout: "v", gap: "space/1" });
    text(total, "174,20€", wide ? "display-wide/semibold" : "display/semibold", "color/on-hero", { name: "Figure" });
    small(total, "All recorded amounts in this year. Includes known amounts from 1 incomplete day.");
    const next = stratum(f, 1, wide, { pad: "space/3", gap: "space/1" });
    const pr = frame(next, { name: "Projection", layout: "h", gap: "space/2", cross: "baseline" });
    text(pr, "Yearly projection", "small/semibold", "color/hero-muted");
    text(pr, "Estimate", "caption/regular", "color/hero-muted");
    text(next, "3˙551,78€", "title/semibold", "color/on-hero");
    small(next, "Daily average × 261 weekdays. Holidays and leave are not deducted.");
    const row = frame(stratum(f, 2, wide), { name: "Recorded days", layout: "h", h: 56, gap: "space/2" });
    text(row, "Recorded days", "body/semibold", "color/on-hero", { fill: true });
    text(row, "13 · 1 incomplete", "caption/regular", "color/hero-muted");
    icon(row, "chevron", "size/icon-small", "color/hero-muted");
    return f;
  }), 2);
}
// Activity: a read-only list, so its rows are flat and ruled, never raised.
const CATEGORY_NAMES = ["Outbound commute", "Lunch", "Inbound commute", "Dinner", "Other expenses"];
const COLUMN_NAMES = ["Outbound", "Lunch", "Inbound", "Dinner", "Other"]; // a column holds an amount, so its head has only the short name
export function activityParts(track) {
  track("Status tabs", ["All", "Portfolio", "Expenses"], 0, "Tab", 296);
  track("Day tabs", ["All days", "Complete", "Incomplete"], 0, "Tab", 276);
  const ruled = (f) => add("node.set", { ids: [ref(f)], stroke: { $var: "edge/card" }, strokeTopWeight: 1, strokeRightWeight: 0, strokeBottomWeight: 0, strokeLeftWeight: 0 });
  const cell = (p, s, w, style, color, name) => text(p, s, style, color, { name, w, align: "right" });
  const badge = (p, result, w) => {
    const box = frame(p, { name: "State", layout: "h", ...(w ? { sizingH: "fixed", w, h: 18, main: "max" } : { sizingH: "hug", main: "max" }) });
    instance(box, C.Status, { Kind: result === "Complete" ? "Recorded" : "Needs review", Label: result });
  };

  const head = frame(null, { name: "Column head", w: 742, layout: "h", gap: "space/2", pad: ["space/0", "space/0", "space/2", "space/0"], cross: "max" });
  text(head, " ", "caption/regular", "color/muted", { fill: true });
  CATEGORY_NAMES.forEach((n, i) => cell(head, COLUMN_NAMES[i], 68, "caption/regular", "color/muted", n));
  text(head, "Status", "caption/regular", "color/muted", { w: 88, align: "right" });
  cell(head, "Total", 72, "caption/regular", "color/muted", "Total");
  single("Column head", head);

  const wk = frame(null, { name: "Week head", w: 296, layout: "h", main: "spaceBetween", cross: "baseline", pad: ["space/3", "space/0", "space/2", "space/0"] });
  const wl = text(wk, "Week of Monday 16 November", "small/semibold", "color/text", { name: "Week" });
  const wc = text(wk, "2 days", "caption/regular", "color/muted", { name: "Count" });
  single("Week head", wk); prop("Week", [wl]); prop("Count", [wc]);

  const days = [], details = [], totals = [], amounts = CATEGORY_NAMES.map(() => []);
  const DAY = { Complete: ["Tuesday 17 November", "3 amounts of 5 recorded", "11,80€", ["2,40€", "7,00€", "2,40€", "-", "-"]], Incomplete: ["Tuesday 10 November", "Missing inbound commute", "10,90€", ["2,40€", "8,50€", "-", "-", "-"]] };
  set("Activity row", ["Wide", "Stacked"].flatMap((layout) => ["Complete", "Incomplete"].map((result) => {
    const wide = layout === "Wide", [date, detail, total, costs] = DAY[result];
    const f = frame(null, { name: `Layout=${layout}, Result=${result}`, w: wide ? 742 : 294, layout: wide ? "h" : "v", gap: wide ? "space/2" : "space/1", pad: ["space/2-5", "space/0"], cross: "min" });
    ruled(f);
    const line1 = wide ? f : frame(f, { name: "First line", layout: "h", gap: "space/2", main: "spaceBetween", cross: "baseline" });
    if (wide) {
      const who = frame(f, { name: "Day", layout: "v", gap: "space/1", sizingH: "fill" });
      days.push(text(who, date, "small/semibold", "color/text", { name: "Date" }));
      details.push(text(who, detail, "caption/regular", "color/muted", { name: "Detail", fill: true }));
      CATEGORY_NAMES.forEach((n, i) => amounts[i].push(cell(f, costs[i], 68, "small/regular", "color/muted", n)));
      badge(f, result, 88);
      totals.push(cell(f, total, 72, "small/semibold", "color/text", "Total"));
    } else {
      days.push(text(line1, date, "small/semibold", "color/text", { name: "Date" }));
      totals.push(text(line1, total, "body/semibold", "color/text", { name: "Total" }));
      const line2 = frame(f, { name: "Second line", layout: "h", gap: "space/2", main: "spaceBetween", cross: "center" });
      details.push(text(line2, detail, "caption/regular", "color/muted", { name: "Detail", fill: true }));
      badge(line2, result);
    }
    return f;
  })), 1);
  prop("Date", days); prop("Detail", details); prop("Total", totals);
  CATEGORY_NAMES.forEach((n, i) => prop(n, amounts[i]));

  // money in or out of one fund, or a month of expenses: flat on its card, and the whole row opens what it names
  const names = [], notes = [], sums = [], says = [];
  set("Entry row", each(["Portfolio", "Expenses"]).map(([kind, state]) => {
    const fund = kind === "Portfolio";
    const f = control(null, "flat", state, { name: `Kind=${kind}, Interaction=${state}`, w: 358, layout: "h", gap: "space/2", pad: ["space/2-5", "space/2"], cross: "center", radius: "shape/md" });
    const tile = frame(f, { name: "Kind", w: 40, h: 40, ...centered, radius: "shape/md", fill: fund ? "column/chosen" : "color/surface-2" });
    icon(tile, fund ? "portfolio" : "expenses", "size/icon-large", fund ? "color/accent" : "color/muted");
    const words = frame(f, { name: "Words", layout: "v", gap: "space/1", sizingH: "fill" });
    names.push(text(words, fund ? "Global Equity" : "Work expenses", "small/semibold", "color/text", { name: "Name", fill: true }));
    notes.push(text(words, fund ? "Statement of Tue 1 Sep" : "10 days", "caption/regular", "color/muted", { name: "Detail", fill: true }));
    const money = frame(f, { name: "Money", layout: "v", gap: "space/1", sizingH: "hug", cross: "max" });
    sums.push(text(money, fund ? "3˙190,00€" : "129,05€", "body/semibold", "color/text", { name: "Amount" }));
    says.push(instance(money, C.Status, fund ? { Kind: "Note", Label: "You paid" } : { Kind: "Recorded", Label: "Complete" }));
    icon(f, "chevron", "size/icon-small", "color/muted");
    return f;
  }));
  prop("Name", names); prop("Detail", notes); prop("Amount", sums);

  // what is listed, on the screen's one deep card. Money in funds and money spent stand in bands of their own
  const views = ["All", "Portfolio", "Expenses", "Not fully known"].flatMap((view) => ["Phone", "Desktop"].map((layout) => [layout, view]));
  set("View card", views.map(([layout, view]) => {
    const wide = layout === "Desktop", known = view !== "Not fully known", funds = view === "All" || view === "Portfolio";
    const f = deepCard(null, `Layout=${layout}, View=${view}`, { w: wide ? 360 : 358 });
    const { figure } = deepHead(stratum(f, 0, wide, { main: "min", gap: "space/3" }), wide, "In this view", funds ? "Net invested" : "Recorded total", funds ? "97˙098,35€" : known ? "174,20€" : view);
    if (!known) add("style.apply", { ids: [ref(figure)], style: "display/semibold" }); // the words are wider than any amount
    const pair = (into, label, value) => {
      const r = frame(into, { name: label, layout: "h", main: "spaceBetween", cross: "baseline" });
      text(r, label, "small/regular", "color/hero-muted");
      text(r, value, "small/semibold", "color/on-hero");
    };
    const small = (into, words) => text(into, words, "caption/regular", "color/hero-muted", { fill: true });
    const first = stratum(f, 1, wide, { pad: "space/3", gap: "space/2" });
    if (funds) {
      pair(first, "Put in by your first statement", "22˙300,00€"); pair(first, "You paid", "147˙048,91€"); pair(first, "You received", "72˙250,56€");
      small(first, "Switches and payouts count too.");
      if (view === "Portfolio") return f;
      const spent = stratum(f, 2, wide, { pad: "space/3", gap: "space/2" });
      text(spent, "Work expenses", "small/semibold", "color/on-hero");
      pair(spent, "Recorded total", "174,20€"); pair(spent, "Days", "13");
      return f;
    }
    pair(first, "Complete days", "12"); pair(first, "Incomplete days", "1");
    small(first, "Incomplete days add only the amounts they have. Nothing is filled in.");
    const kinds = stratum(f, 2, wide, { pad: "space/3", gap: "space/2" });
    text(kinds, "Categories", "small/semibold", "color/on-hero");
    ["28,80€", known ? "107,00€" : "-", "26,40€", "12,00€", "0,00€"].forEach((a, i) => pair(kinds, CATEGORY_NAMES[i], a));
    return f;
  }), 2);
}
// Import: two ways in, then what to know. Only the buttons are tappable, so the boxes stay flat.
export function importParts() {
  const titles = [], bodies = [];
  set("Import choice", ["Bank file", "By hand"].map((way) => {
    const bank = way === "Bank file";
    const f = frame(null, { name: "Way=" + way, w: 326, layout: "v", gap: "space/3", pad: "space/3", radius: "shape/md", stroke: "edge/card", fill: "color/surface-2" });
    const words = frame(f, { name: "Words", layout: "v", gap: "space/2" });
    titles.push(text(words, bank ? "I have my bank's Excel file" : "I want to type it myself", "body/semibold", "color/text", { name: "Title" }));
    bodies.push(text(words, bank ? "The quickest way: the .xlsx file of your holdings from Fideuram fills in every value and share count. It is read in this browser and never uploaded. Only what you confirm is saved, to your own Google Sheet." : "Good after adding or taking out money. You need each fund's value from your bank.", "small/regular", "color/muted", { name: "Body", fill: true }));
    instance(f, C.Button, { Kind: bank ? "Accent" : "Secondary", Label: bank ? "Choose Excel files" : "Enter values" }, { sizingH: "fill", height: 48 });
    return f;
  }), 1);
  prop("Title", titles); prop("Body", bodies);

  set("File field", each(["No", "Yes"], ["Rest", "Focus", "Disabled"]).map(([chosen, state]) => {
    const off = state === "Disabled";
    const file = frame(null, { name: `Chosen=${chosen}, Interaction=${state}`, w: 358, h: 56, layout: "h", gap: "space/3", pad: "space/2", cross: "center", radius: "shape/lg", fill: "color/surface", stroke: "edge/card", ...(state === "Focus" ? { depth: "focus", clip: true } : {}) });
    // concentric with its box: 16 outside, 8 of room, 8 inside
    const pick = instance(file, C.Button, { Kind: "Secondary", Interaction: off ? "Disabled" : "Rest", Label: "Choose file" }, { width: 120, height: 40, cornerRadius: 8 });
    add("variable.bind", { ids: [ref(pick)], field: "cornerRadius", variable: "shape/sm" });
    const name = text(file, chosen === "Yes" ? "history.json" : "No file chosen", "small/regular", chosen === "Yes" ? "color/text" : "color/muted", { name: "File name", fill: true });
    if (off) add("node.set", { ids: [ref(name)], opacity: 0.5 }); // the box stays; what is in it fades, as in the app
    return file;
  }), 3);

  // one saved statement, read until one is being picked
  const dates = [], counts = [];
  const row = frame(null, { name: "Statement row", w: 326, layout: "v", gap: "space/0" });
  rect(row, { name: "Divider", fill: "edge/divider", w: 326, h: 1, sizingH: "fill" });
  const body = frame(row, { name: "Body", layout: "h", gap: "space/2", pad: ["space/1", "space/0"], cross: "center" });
  const words = frame(body, { name: "Words", layout: "v", gap: "space/1" });
  dates.push(text(words, "15 December 2026", "small/semibold", "color/text", { name: "Date", fill: true }));
  counts.push(text(words, "3 funds", "caption/regular", "color/muted", { name: "Funds", fill: true }));
  single("Statement row", row); prop("Date", dates); prop("Funds", counts);
}
// Fund: a row that says what it opens in two lines
export function fundParts() {
  const labels = [], notes = [];
  set("Detail row", STATES.map((state) => {
    const f = control(null, "surface", state, { name: "Interaction=" + state, w: 326, layout: "h", gap: "space/2", pad: ["space/2", "space/3"], cross: "center", radius: "shape/md" });
    const words = frame(f, { name: "Words", layout: "v", gap: "space/1", sizingH: "fill" });
    labels.push(text(words, "Earlier statements", "small/semibold", "color/text", { name: "Label", fill: true }));
    notes.push(text(words, "236 more, back to 15 January 2022.", "caption/regular", "color/muted", { name: "Note", fill: true }));
    icon(f, "chevron", "size/icon-small", "color/muted");
    return f;
  }));
  prop("Label", labels); prop("Note", notes);
}
// Month by month: the statement picker, its steps, and the comparison tables' rows
const WIDE = 7, NARROW = 1; // a phone shows the newest statement whole, beside the two pinned columns
export function monthParts() {
  const value = [];
  set("Statement field", STATES.filter((s) => s !== "Pressed").map((state) => {
    const f = control(null, "field", state, { name: "Interaction=" + state, w: 326, h: 48, layout: "h", gap: "space/2", pad: ["space/0", "space/3"], cross: "center", radius: "shape/md" });
    rect(f, { name: "Ring", fill: "color/surface", stroke: "color/accent", strokeWidth: 2, w: 8, h: 8, radius: "shape/full" });
    value.push(text(f, "15 Dec 2026", "small/regular", "color/text", { name: "Value", fill: true }));
    icon(f, "chevron-down", "size/icon-small", "color/muted");
    return f;
  }), 4);
  prop("Value", value);

  set("Step button", each(["Previous", "Next", "Latest"]).map(([way, state]) => {
    const f = control(null, "raised", state, { name: `Way=${way}, Interaction=${state}`, w: 104, h: 44, layout: "h", main: "center", cross: "center", gap: "space/1", radius: "shape/md" });
    if (way === "Previous") icon(f, "chevron-left", "size/icon-small", "color/text");
    text(f, way, "small/semibold", "color/text", { name: "Label" });
    if (way === "Next") icon(f, "chevron", "size/icon-small", "color/text");
    return f;
  }));

  // one row of a comparison table; the last column is the chosen statement
  const slots = {};
  const variants = ["Wide", "Narrow"].flatMap((layout) => ["Head", "Value", "Pair"].map((kind) => {
    const wide = layout === "Wide", cells = wide ? WIDE : NARROW, head = kind === "Head", pair = kind === "Pair";
    const [name, amounts, percents] = months.portfolio[pair ? 1 : 0]; // two rows of the page's own table
    const labelWidth = wide ? 144 : 112, measure = wide ? 98 : 92, cell = wide ? 123 : 120, h = pair ? (wide ? 56 : 72) : head ? 32 : wide ? 40 : 56;
    const f = frame(null, { name: `Layout=${layout}, Kind=${kind}`, w: labelWidth + measure + cells * cell, layout: "v", gap: "space/0" });
    const r = frame(f, { name: "Cells", layout: "h", gap: "space/0", h, cross: "center" });
    const first = frame(r, { name: "Row label", layout: "h", w: labelWidth, h, cross: "center", pad: ["space/0", "space/2", "space/0", "space/0"] });
    (slots.Label ??= []).push(text(first, head ? "Portfolio" : name, head ? "caption/semibold" : "small/semibold", head ? "color/muted" : "color/text", { name: "Label", fill: true }));
    const kindOf = frame(r, { name: "Measure", layout: "v", w: measure, h, gap: pair ? "space/1" : "space/0", main: "center" });
    (slots.M1 ??= []).push(text(kindOf, head ? "Measure" : "Currency", head ? "caption/semibold" : "caption/regular", "color/muted", { name: "M1", fill: true }));
    if (pair) (slots.M2 ??= []).push(text(kindOf, "Percentage", "caption/regular", "color/muted", { name: "M2", fill: true }));
    for (let i = WIDE - cells + 1; i <= WIDE; i++) {
      const col = frame(r, { name: "Column " + i, layout: "v", w: cell, h, gap: pair ? "space/1" : "space/0", main: "center", cross: "max", pad: ["space/0", head ? "space/2" : "space/1"], ...(i === WIDE ? { fill: "column/chosen" } : {}) });
      if (head) {
        const top = frame(col, { name: "Heading", layout: "h", gap: "space/1", main: "max", cross: "center" });
        if (i === WIDE) rect(top, { name: "Ring", fill: "color/surface", stroke: "color/accent", strokeWidth: 2, w: 8, h: 8, radius: "shape/full" });
        (slots["A" + i] ??= []).push(text(top, months.heads[i - 1], "caption/semibold", "color/muted", { name: "A" + i, align: "right" }));
      } else {
        // each figure sits in its own pill, so the best month can be filled and the lowest outlined
        const figure = (key, chars, style) => {
          const pill = frame(col, { name: "Pill " + key, layout: "h", sizingH: "hug", pad: ["space/0", "space/1"], radius: "shape/sm" });
          (slots[key] ??= []).push(text(pill, chars, style, "color/text", { name: key }));
        };
        figure("A" + i, amounts[i - 1], kind === "Value" ? "small/semibold" : "small/regular");
        if (pair) figure("B" + i, percents[i - 1], "small/regular");
      }
    }
    rect(f, { name: "Divider", fill: "edge/divider", w: labelWidth + measure + cells * cell, h: 1, sizingH: "fill" });
    return f;
  }));
  set("Month row", variants, 1);
  Object.entries(slots).forEach(([n, l]) => prop(n, l));
}
// where a longer import stands: it informs, so it stays flat
export function trailParts() {
  const WAYS = [["File", ["Values", "Money", "Check", "Saving", "Done"], ["Values", "Bought and sold", "Check", "Saved"]], ["List", ["Values", "Money", "Check", "Saving", "Done"], ["Values", "Bought and sold", "Check", "Saved"]], ["Hand", ["Funds", "Values", "Check", "Saving", "Done"], ["Funds", "Values", "Check", "Saved"]]];
  set("Step trail", WAYS.flatMap(([way, steps, labels]) => steps.map((at, current) => {
    const t = frame(null, { name: `Way=${way}, Step=${at}`, layout: "h", sizingH: "hug", h: 24, gap: "space/3", cross: "center" });
    labels.forEach((label, i) => {
      const step = frame(t, { name: label, layout: "h", sizingH: "hug", gap: "space/1", cross: "center" });
      const on = i === current;
      const color = on ? "color/accent" : i < current ? "color/text" : "color/muted";
      text(step, "0" + (i + 1), "caption/semibold", color, { name: "Number" });
      text(step, label, on ? "caption/semibold" : "caption/regular", color, { name: "Label" });
    });
    return t;
  })), 1);
}
// one labeled figure or setting: ruled on a phone, label over value where facts sit side by side
export function factParts() {
  const labels = [], values = [];
  set("Fact", ["Row", "Stacked"].map((layout) => {
    const row = layout === "Row";
    const f = frame(null, { name: "Layout=" + layout, w: 296, layout: "v", gap: "space/0" });
    const body = frame(f, { name: "Body", layout: row ? "h" : "v", gap: row ? "space/3" : "space/1", pad: ["space/2", "space/0"], cross: "min" });
    labels.push(text(body, "Statements saved", "small/regular", "color/muted", row ? { name: "Label", fill: true } : { name: "Label" }));
    values.push(text(body, "248", "small/semibold", "color/text", { name: "Value", ...(row ? { align: "right" } : { fill: true }) }));
    if (row) rect(f, { name: "Divider", fill: "edge/divider", w: 296, h: 1, sizingH: "fill" });
    return f;
  }), 1);
  prop("Label", labels);
  prop("Value", values);
}
export function popupParts() {
  const header = frame(null, { name: "Popup header", w: 360, layout: "v", gap: "space/0" });
  const bar = frame(header, { name: "Bar", layout: "h", gap: "space/2-5", pad: "space/3" });
  const t = text(bar, "Compare funds", "lead/semibold", "color/text", { name: "Title", fill: true });
  instance(bar, C["Icon button"], { Icon: "close" });
  rect(header, { name: "Divider", fill: "edge/divider", w: 360, h: 1, sizingH: "fill" });
  single("Popup header", header); prop("Title", [t]);

  // table rows inform, so flat with a divider
  const cells = { First: [], Second: [], Third: [] };
  const notes = [];
  set("Table row", ["Head", "Row", "Noted", "Unconfirmed"].map((kind) => {
    const h = kind === "Head", style = h ? "caption/semibold" : "small/regular", color = h ? "color/muted" : "color/text";
    const f = frame(null, { name: "Kind=" + kind, w: 328, layout: "v", gap: "space/0" });
    const r = frame(f, { name: "Cells", layout: "h", gap: "space/3", pad: ["space/2", "space/0"] });
    const first = frame(r, { name: "First column", layout: "v", gap: "space/0" });
    cells.First.push(text(first, h ? "Statement" : "15 December 2026", h ? style : "small/semibold", color, { name: "First", fill: true }));
    if (kind === "Noted") notes.push(text(first, "Statement", "caption/regular", "color/muted", { name: "Note", fill: true }));
    if (kind === "Unconfirmed") { // no figures of its own: the sentence says what was sent, over a dashed line
      cells.Second.push(text(r, "Save of 18 November 2026, 117˙000,00€", style, "color/muted", { name: "Second", fill: true }));
      add("node.set", { ids: [ref(first)], sizingH: "fixed", width: 104 });
      add("node.set", { ids: [ref(r)], crossAlign: "min" });
      line(frame(f, { name: "Divider", w: 328, h: 1, sizingH: "fill", clip: true }), "Dashes", "M0 0.5 L1200 0.5", "edge/divider", 1, { dashes: [4, 4], strokeCap: "none" });
      return f;
    }
    cells.Second.push(text(r, h ? "Value" : "25˙185,81€", style, color, { name: "Second", align: "right", w: 84 }));
    cells.Third.push(text(r, h ? "Net invested" : "17˙610,00€", style, color, { name: "Third", align: "right", w: 84 }));
    rect(f, { name: "Divider", fill: "edge/divider", w: 328, h: 1, sizingH: "fill" });
    return f;
  }), 1);
  Object.entries(cells).forEach(([n, l]) => prop(n, l));
  add("component.addProperty", { id: ref(notes[0]), name: "Note", type: "text" });

  // one recorded date on a phone
  const rc = frame(null, { name: "Record card", w: 328, layout: "v", gap: "space/2", pad: "space/2-5", radius: "shape/md", stroke: "edge/card", fill: "color/surface" });
  const date = text(rc, "26 January 2022", "small/semibold", "color/text", { name: "Date" });
  const note = text(rc, "January 2022 close", "caption/regular", "color/muted", { name: "Note" });
  const pair = frame(rc, { name: "Values", layout: "h", gap: "space/3", cross: "min" });
  const values = {};
  for (const side of ["First", "Second"]) {
    const g = frame(pair, { name: side, layout: "v", gap: "space/1" });
    values[side + " label"] = text(g, side === "First" ? "Portfolio value" : "Net invested", "caption/regular", "color/muted", { name: side + " label" });
    values[side + " value"] = text(g, side === "First" ? "23˙650,48€" : "22˙300,00€", "small/semibold", "color/text", { name: side + " value" });
  }
  single("Record card", rc); prop("Date", [date]); prop("Note", [note]);
  Object.entries(values).forEach(([n, l]) => prop(n, [l]));

  const d = frame(null, { name: "Definition", w: 328, layout: "v", gap: "space/1" });
  const term = text(d, "Net invested", "small/semibold", "color/text", { name: "Term", fill: true });
  const meaning = text(d, "Money you paid in, minus money you took out.", "small/regular", "color/muted", { name: "Meaning", fill: true });
  single("Definition", d); prop("Term", [term]); prop("Meaning", [meaning]);
}
