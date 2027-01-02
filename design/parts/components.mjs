// Every reusable part, built only from tokens. Screens may use nothing that repeats outside this file.
import { add, ref, run, bind, V, frame, text, rect, line, icon, instance, brandMark } from "../file/lib.mjs";
import { control, STATES } from "../system/states.mjs";
import { held, latest, totalGain, current, previous, at, eur, pct, monthOf } from "../system/data.mjs";
import { C, each, single, set, prop, optional, well, floating, glass, centered, ITEMS, deepCard, stratum, deepHead, ledger, barPieces } from "./kit.mjs";
import { readingParts } from "./chart-parts.mjs";
import { expenseParts, activityParts, importParts, fundParts, trailParts, factParts, popupParts } from "./page-parts.mjs";
import { reportParts } from "./report-parts.mjs";
import { expenseStateParts } from "./expense-states.mjs";
import { headerChips } from "./header-chips.mjs";

export * from "./kit.mjs";

/** A falling figure on the deep card: its amount and percentage in the card's red. */
const losing = (row) => ["Amount", "Percent"].forEach((name) =>
  add("node.set", { ids: [{ $ref: run("node.find", { root: ref(row), name, type: "TEXT" }), field: "ids/0" }], fill: V("color/hero-loss") }));

export function components() {
  // Icon button
  set("Icon button", each(["refresh", "eye", "panel", "close", "chevron-left", "chevron", "eye-off", "sidebar-closed", "reset"]).map(([n, state]) => {
    const f = control(null, "raised", state, { name: `Icon=${n}, Interaction=${state}`, w: 40, h: 40, ...centered, radius: "shape/md" });
    icon(f, n, "size/icon", "color/text");
    return f;
  }));

  // Button: the one filled primary, and the raised secondary. Busy words are the app's own.
  const labels = [];
  set("Button", each(["Primary", "Accent", "Secondary"], [...STATES, "Busy"]).map(([kind, state]) => {
    const primary = kind !== "Secondary"; // Accent is the primary button without the download mark
    const on = state === "Disabled" && primary ? "color/muted" : "color/on-primary";
    const f = control(null, primary ? "primary" : "raised", state, { name: `Kind=${kind}, Interaction=${state}`, w: 200, h: primary ? 48 : 40, ...centered, pad: ["space/0", "space/3"], gap: "space/2", radius: "shape/md" });
    if (kind === "Primary" && state !== "Busy") icon(f, "download", "size/icon", on, { selected: true });
    labels.push(text(f, state === "Busy" ? (primary ? "Saving…" : "Waiting for Google…") : primary ? "Add statement" : "Continue with Google", primary ? "body/semibold" : "small/semibold", primary ? on : "color/text", { name: "Label" }));
    return f;
  }), 6);
  prop("Label", labels);

  // a text link or quiet action
  const linkLabels = [];
  const LINKS = { Action: ["small/semibold", "color/muted"], Demo: ["small/regular", "color/accent"], Legal: ["caption/regular", "color/muted"] };
  set("Link", each(Object.keys(LINKS)).map(([kind, state]) => {
    const f = control(null, "flat", state, { name: `Kind=${kind}, Interaction=${state}`, layout: "h", sizingH: "hug", h: 44, pad: ["space/0", "space/2"], radius: "shape/sm" });
    linkLabels.push(text(f, { Action: "Clear search", Demo: "One fund", Legal: "Privacy policy" }[kind], ...LINKS[kind], { name: "Label", underline: kind === "Legal" || state === "Hover" }));
    return f;
  }));
  prop("Label", linkLabels);

  // navigation entry: one variant per destination, so the sidebar and tab bar are built from it
  const navLabels = [];
  const navItem = (name, ic, place, current, state) => {
    const [item, folded] = name.split(", ");
    const tab = place === "Tab", on = current === "Yes", holds = current === "Holds";
    const f = control(null, on ? "surface" : "flat", state, { name: `Item=${folded ? item + " folded" : item}, Place=${place}, Current=${current}, Interaction=${state}`, layout: tab ? "v" : "h", sizingH: "fixed", w: tab ? 72 : 176, h: tab ? 52 : 40, gap: tab ? "space/1" : "space/2-5", pad: ["space/0", tab ? "space/0" : "space/2-5"], main: tab ? "center" : "min", cross: "center", radius: "shape/md" });
    if (item === "Reports") frame(f, { name: "Small step in", w: 0, h: 24 }); // a page within another stands 12 further in
    if (on && state === "Rest") add("node.set", { ids: [ref(f)], stroke: { $var: "edge/control" } });
    icon(f, ic, "size/icon-large", on || holds ? "color/accent" : "color/muted", { selected: on || holds });
    navLabels.push(text(f, item, tab ? (on ? "caption/semibold" : "caption/regular") : on ? "small/semibold" : "small/regular", on ? "color/accent" : "color/muted", { name: "Label", ...(item === "Portfolio" && !tab ? { fill: true } : {}) }));
    // the pages within unfold here, so the chevron points down, and up while they are listed
    if (item === "Portfolio" && !tab) icon(f, folded ? "chevron-down" : "chevron-up", "size/icon-small", "color/muted");
    return f;
  };
  // Holds: the page shown is within this one, so the icon stays solid and the word rests
  set("Nav item", [...ITEMS.flatMap(([item, ic]) => ["Sidebar", "Tab"].flatMap((place) => ["No", "Yes"].flatMap((current) => STATES.map((state) => navItem(item, ic, place, current, state))))),
    ...["No", "Yes"].flatMap((current) => STATES.map((state) => navItem("Reports", "reports", "Sidebar", current, state))),
    ...STATES.map((state) => navItem("Portfolio", "portfolio", "Sidebar", "Holds", state)),
    ...["No", "Yes"].flatMap((current) => STATES.map((state) => navItem("Portfolio, folded", "portfolio", "Sidebar", current, state)))]);
  prop("Label", navLabels);

  // Segment, the track that holds segments, and the three tracks the app uses
  const segs = [];
  set("Segment", each([["Idle", "Tab"], ["Selected", "Tab"], ["Idle", "Small"], ["Selected", "Small"]]).map(([[chosen, sz], state]) => {
    const on = chosen === "Selected", small = sz === "Small";
    const f = control(null, on ? "surface" : "flat", state, { name: `State=${chosen}, Size=${sz}, Interaction=${state}`, w: small ? 36 : 96, h: small ? 28 : 32, ...centered, radius: "shape/sm" });
    if (on && state === "Rest") add("node.set", { ids: [ref(f)], stroke: { $var: "edge/control" } });
    segs.push(text(f, small ? "All" : "Holdings", small ? (on ? "caption/semibold" : "caption/regular") : on ? "small/semibold" : "small/regular", on ? "color/accent" : "color/muted", { name: "Label" }));
    return f;
  }));
  prop("Label", segs);
  const trackOf = (name, items, chosen, segSize, w) => {
    const t = frame(null, { name, w, h: segSize === "Tab" ? 40 : 36, layout: "h", pad: "space/1", radius: "shape/md", ...well });
    items.forEach((l, i) => instance(t, C.Segment, { State: i === chosen ? "Selected" : "Idle", Size: segSize, Label: l }, { sizingH: "fill", sizingV: "fill" }));
    return t;
  };
  const track = (name, ...how) => single(name, trackOf(name, ...how));
  const SECTIONS = ["Performance", "Holdings", "Trends"];
  set("Section tabs", SECTIONS.map((section, i) => trackOf("Chosen=" + section, SECTIONS, i, "Tab", 448)), 1); // wide enough that the longest name has the room the others have
  // the period in its two lengths: each whole name is as wide as its words, the letters share the width
  const short = trackOf("Words=Short", ["1W", "2W", "1M", "3M", "6M", "YtD", "1Y", "3Y", "All"], 8, "Small", 332);
  const long = frame(null, { name: "Words=Long", sizingH: "hug", h: 44, layout: "h", pad: "space/1", radius: "shape/md", ...well });
  [["1 week", 56], ["2 weeks", 62], ["1 month", 61], ["3 months", 68], ["6 months", 68], ["Year to date", 86], ["1 year", 52], ["3 years", 57], ["All", 48]].forEach(([l, w], i) =>
    instance(long, C.Segment, { State: i === 8 ? "Selected" : "Idle", Size: "Small", Label: l }, { width: w, sizingV: "fill" }));
  add("node.set", { ids: [ref(short)], height: 44 });
  set("Range", [short, long], 1);
  // the point step is a setting, not a second range: a small button that opens its three choices
  const LIVE = ["Rest", "Hover", "Pressed", "Focus"];
  const stepLabels = [];
  set("Step picker", ["No", "Yes"].flatMap((open) => LIVE.map((state) => {
    const f = control(null, "raised", open === "Yes" && ["Rest", "Hover"].includes(state) ? "Pressed" : state, { name: `Open=${open}, Interaction=${state}`, h: 36, sizingH: "hug", layout: "h", gap: "space/1", pad: ["space/0", "space/2", "space/0", "space/2-5"], cross: "center", radius: "shape/md" });
    stepLabels.push(text(f, "Monthly", "small/semibold", "color/text", { name: "Label" }));
    icon(f, open === "Yes" ? "chevron-up" : "chevron-down", "size/icon-small", "color/muted");
    return f;
  })), 4);
  prop("Label", stepLabels);
  const optionLabels = [];
  set("Step option", ["No", "Yes"].flatMap((chosen) => [...LIVE, "Disabled"].map((state) => {
    const on = chosen === "Yes";
    const f = control(null, "flat", state, { name: `Chosen=${chosen}, Interaction=${state}`, w: 160, h: 44, layout: "h", main: "spaceBetween", cross: "center", pad: ["space/0", "space/2-5"], radius: "shape/md" });
    if (on) add("node.set", { ids: [ref(f)], fill: { $var: "column/chosen" } });
    optionLabels.push(text(f, "Monthly", on ? "small/semibold" : "small/regular", on ? "color/accent" : "color/text", { name: "Label" }));
    if (on) icon(f, "check", "size/icon-small", "color/accent");
    return f;
  })), 5);
  prop("Label", optionLabels);
  set("Step menu", ["Daily", "Weekly", "Monthly"].map((value) => {
    const f = frame(null, { name: "Value=" + value, w: 168, layout: "v", gap: "space/0", pad: "space/1", ...floating });
    text(frame(f, { name: "Head", layout: "h", pad: ["space/2", "space/2-5", "space/1", "space/2-5"] }), "One point per", "caption/regular", "color/muted", { name: "Heading" });
    for (const label of ["Daily", "Weekly", "Monthly"]) instance(f, C["Step option"], { Chosen: label === value ? "Yes" : "No", Interaction: "Rest", Label: label }, { sizingH: "fill" });
    return f;
  }), 3);

  // Auto is an icon with its word; a phone under 400 wide has room for the icon alone. Its spoken name is Auto in both.
  // Words=One is the single button of a very narrow phone, which goes through light, dark and Auto
  set("Theme switch", ["Yes", "No", "One"].map((words) => {
    if (words === "One") {
      const one = control(null, "raised", "Rest", { name: "Words=One", w: 40, h: 40, ...centered, radius: "shape/md" });
      icon(one, "theme-auto", "size/icon", "color/accent");
      return one;
    }
    const f = frame(null, { name: "Words=" + words, h: 40, sizingH: "hug", layout: "h", pad: "space/1", radius: "shape/md", ...well });
    const now = frame(f, { name: "Current theme", w: 32, h: 32, ...centered });
    for (const [glyph, theme] of [["sun", "shown/light"], ["moon", "shown/dark"]]) bind(icon(now, glyph, "size/icon", "color/muted"), "visible", theme);
    const auto = control(f, "surface", "Rest", { name: "Auto option", h: 32, radius: "shape/sm", ...(words === "Yes" ? { w: 66, layout: "h", gap: "space/1" } : { w: 32, ...centered }) });
    add("node.set", { ids: [ref(auto)], stroke: { $var: "edge/control" } });
    // 6 to the left of the icon and 9 to the right of the word, which together look centered
    icon(words === "Yes" ? frame(auto, { name: "Icon place", w: 26, h: 20, layout: "h", main: "max" }) : auto, "theme-auto", "size/icon", "color/accent");
    if (words === "Yes") text(auto, "Auto", "caption/semibold", "color/accent", { name: "Label" });
    return f;
  }), 3);

  // Disclosure row, sort control, search field
  const drl = [], drc = [], spv = [], sft = [];
  // Right opens a popup; Down and Up are a row that opens in place
  set("Disclosure row", each([["Right", "chevron"], ["Down", "chevron-down"], ["Up", "chevron-up"]]).map(([[way, mark], state]) => {
    const f = control(null, "surface", state, { name: `Chevron=${way}, Interaction=${state}`, w: 320, h: 48, layout: "h", gap: "space/2", pad: ["space/0", "space/3"], radius: "shape/md" });
    const words = frame(f, { name: "Words", layout: "h", gap: "space/2" });
    drl.push(text(words, "Chart details", "small/semibold", "color/text", { name: "Label", fill: true }));
    drc.push(text(words, "2", "small/regular", "color/muted", { name: "Count" })); // how many it holds: hidden until a row has one
    icon(f, mark, "size/icon-small", "color/muted");
    return f;
  }));
  prop("Label", drl); prop("Count", drc);
  add("node.set", { ids: drc.map(ref), visible: false });

  set("Sort control", STATES.map((state) => {
    const f = control(null, "raised", state, { name: "Interaction=" + state, h: 36, sizingH: "hug", layout: "h", gap: "space/1", pad: ["space/0", "space/2", "space/0", "space/2-5"], radius: "shape/md" }); // the Step picker's twin
    text(f, "Sort", "small/regular", "color/muted");
    spv.push(text(f, "Default", "small/semibold", "color/text", { name: "Value" }));
    icon(f, "chevron-down", "size/icon-small", "color/muted");
    return f;
  }));
  prop("Value", spv);

  set("Search field", [...STATES.filter((s) => s !== "Pressed"), "Invalid"].map((state) => {
    const f = control(null, "field", state, { name: "Interaction=" + state, w: 296, h: 48, layout: "h", pad: ["space/0", "space/3"], radius: "shape/md" });
    sft.push(text(f, "Name or ISIN", "small/regular", "color/muted", { name: "Placeholder" }));
    return f;
  }), 5);
  prop("Placeholder", sft);

  // Sample notice: informs, so it is flat
  const messages = [], noticeButtons = [];
  set("Notice", ["Stacked", "Row", "Message"].map((layout) => {
    const stacked = layout === "Stacked", bare = layout === "Message"; // Message: the screen itself holds the button
    const f = frame(null, { name: "Layout=" + layout, w: stacked ? 328 : 900, layout: stacked ? "v" : "h", gap: "space/2-5", pad: "space/3", radius: "shape/lg", fill: "color/surface-2", stroke: "edge/notice" });
    const m = frame(f, { name: "Message", layout: "h", gap: "space/2", cross: "min" });
    icon(m, "info", "size/icon-small", "color/muted");
    messages.push(text(m, "Sample portfolio. Continue with Google to see your own statements.", "small/regular", "color/muted", { name: "Message", fill: true }));
    if (!bare) noticeButtons.push(instance(f, C.Button, { Kind: "Secondary", Label: "Continue with Google" }, stacked ? { sizingH: "fill" } : { width: 200 }));
    return f;
  }));

  // Value card: the one focal surface on a screen
  const stats = { label: [], amount: [], percent: [] };
  // Part: one of the two halves of Gain, set in under it.
  set("Stat row", ["Plain", "Change", "Total", "Part"].map((kind) => {
    const total = kind === "Total", plain = kind === "Plain", part = kind === "Part";
    const f = frame(null, { name: "Emphasis=" + kind, w: 312, h: total ? 48 : part ? 32 : 40, layout: "h", gap: "space/2", ...(part ? { pad: ["space/0", "space/0", "space/0", "space/3"] } : {}) });
    stats.label.push(text(f, total ? "Total gain" : plain ? "Net invested" : part ? "Open gain" : "Month so far", total ? "body/semibold" : "small/regular", total ? "color/on-hero" : "color/hero-muted", { name: "Label", fill: true }));
    stats.amount.push(text(f, total ? "+18˙363,54€" : plain ? "97˙098,35€" : part ? "+136,42€" : eur(current.gain, true), total ? "body/semibold" : plain ? "small/semibold" : "small/regular", plain ? "color/on-hero" : "color/hero-gain", { name: "Amount", align: "right", w: 104 }));
    stats.percent.push(text(f, plain || part ? " " : total ? "+18,91%" : pct(current.percent), total ? "body/semibold" : "small/regular", "color/hero-gain", { name: "Percent", align: "right", w: 76 }));
    return f;
  }), 1);
  prop("Label", stats.label); prop("Amount", stats.amount); prop("Percent", stats.percent);

  // Month: what the rows under Total gain say. So far: the month is running. Closed: its last day is known,
  // so one row, named after it. First: a single statement, so there is nothing to compare.
  const vc = { figure: [], meta: [] };
  const july = monthOf("2026-07-01"), first = at("2022-01-15");
  const MONTH = {
    "So far": [`15 December 2026 · ${held.length} funds`, latest, totalGain, [["Change", "Month so far", eur(current.gain, true), pct(current.percent)], ["Change", "Last month", eur(previous.gain, true), pct(previous.percent)]]],
    Closed: [`31 July 2026 · Market · ${july.funds.filter((f) => f.status === "active").length} funds`, july, { amount: july.gain, percent: july.gainPercent }, [["Change", "July", eur(july.monthlyGain, true), pct(july.monthlyGainPercent)]]],
    First: [`15 January 2022 · ${first.funds} funds`, first, first.gain, []],
  };
  set("Value card", Object.keys(MONTH).flatMap((month) => ["Phone", "Desktop"].map((layout) => {
    const wide = layout === "Desktop", f = deepCard(null, `Layout=${layout}, Month=${month}`, { w: wide ? 360 : 358 });
    const [says, worth, gain, rows] = MONTH[month];
    const { line: meta, figure } = deepHead(stratum(f, 0, wide), wide, "Portfolio value", says, eur(worth.value));
    if (month === "So far") { vc.meta.push(meta); vc.figure.push(figure); } // the other months keep the date and value their rows belong to
    ledger(stratum(f, 1, wide), wide, [["Plain", "Net invested", eur(worth.invested)]]);
    ledger(stratum(f, 2, wide), wide, [["Total", "Total gain", eur(gain.amount, true), pct(gain.percent)]]);
    if (rows.length) for (const [i, row] of ledger(stratum(f, 3, wide, { pad: "space/1" }), wide, rows).entries()) if (rows[i][2].startsWith("−")) losing(row);
    instance(stratum(f, 4, wide, { pad: wide ? "space/4" : "space/3" }), C.Button, { Kind: "Primary", Label: "Add statement" }, { sizingH: "fill" });
    return f;
  })), 2);
  prop("Figure", vc.figure); prop("Meta", vc.meta);

  // Fund card: tappable, so raised. Closed up, its total gain stands under its value; open, a page's own lines stand in the middle with the total gain among them.
  const fields = ["Name", "ISIN", "Value", "Gain", "Return", "Net invested", "Share"], lineFields = ["Change name", "Change", "Change percent", "Money name", "Money"];
  const slot = Object.fromEntries([...fields, ...lineFields].map((n) => [n, []])), fullNames = [];
  set("Fund card", ["Closed up", "Open"].flatMap((form) => each(["Gain", "Loss"]).map(([result, state]) => {
    const gain = result === "Gain", c = gain ? "color/gain" : "color/loss"; // two real funds of the sample, each with all of its own figures
    const f = control(null, "surface", state, { name: `Result=${result}, Form=${form}, Interaction=${state}`, w: 324, layout: "v", gap: "space/2-5", pad: "space/3", radius: "shape/md" });
    const top = frame(f, { name: "Head", layout: "v", gap: "space/1" });
    const row = (name, gap) => frame(top, { name, layout: "h", gap, main: "spaceBetween", cross: "min" });
    const first = row("Name and value", "space/3");
    slot.Name.push(text(first, gain ? "Global Equity" : "Emerging Markets", "body/semibold", "color/text", { name: "Name" }));
    slot.Value.push(text(first, gain ? "25˙185,81€" : "37˙908,12€", "body/semibold", "color/text", { name: "Value" }));
    fullNames.push(text(top, gain ? "Demo Global Equity Fund, Class R Accumulating" : "Demo Emerging Markets Fund, Class R Accumulating", "caption/regular", "color/muted", { name: "Full name", fill: true })); // the bank's own name, when the fund goes by a shorter one
    const second = row("ISIN and gain", "space/2");
    slot.ISIN.push(text(second, gain ? "XSDEMOEQ0008" : "XSDEMOEM0002", "caption/regular", "color/muted", { name: "ISIN" }));
    const total = [gain ? "+7˙575,81€" : "−1˙591,88€", gain ? "+43,02%" : "−4,03%"];
    const divider = () => rect(f, { name: "Divider", fill: "edge/divider", w: 292, h: 1, sizingH: "fill" });
    if (form === "Closed up") {
      const pair = frame(second, { name: "Total gain", layout: "h", gap: "space/2", sizingH: "hug" });
      slot.Gain.push(text(pair, total[0], "small/semibold", c, { name: "Gain value" }));
      slot.Return.push(text(pair, total[1], "small/semibold", c, { name: "Return" }));
    } else {
      divider();
      const lines = frame(f, { name: "Lines", layout: "v", gap: "space/2" });
      const line = (name, words, style) => {
        const l = frame(lines, { name, layout: "h", gap: "space/2", cross: "center" });
        const label = text(l, words, "caption/regular", "color/muted", { name: name + " name", fill: true });
        const figure = (s, n, w, color) => text(l, s, style, color, { name: n, w, align: "right" });
        return { label, figure };
      };
      const change = line("Change", "Month so far", "small/semibold"), sum = line("Total gain", "Total gain", "small/regular"), money = line("Money", "You paid", "small/regular");
      const up = gain ? ["−6,12€", "−0,02%", "color/loss"] : ["+197,60€", "+0,52%", "color/gain"]; // what the month did is not what the fund did
      slot["Change name"].push(change.label);
      slot.Change.push(change.figure(up[0], "Change value", 84, up[2])); slot["Change percent"].push(change.figure(up[1], "Change percent", 64, up[2]));
      slot.Gain.push(sum.figure(total[0], "Gain value", 84, c)); slot.Return.push(sum.figure(total[1], "Return", 64, c));
      slot["Money name"].push(money.label);
      slot.Money.push(money.figure("0,00€", "Money value", 84, "color/muted")); money.figure(" ", "No percentage", 64, "color/muted"); // the empty column keeps its place
    }
    divider();
    const bottom = frame(f, { name: "Figures", layout: "h", gap: "space/1" });
    const invested = frame(bottom, { name: "Net invested", layout: "v", gap: "space/1" });
    text(invested, "Net invested", "caption/regular", "color/muted");
    slot["Net invested"].push(text(invested, gain ? "17˙610,00€" : "39˙500,00€", "small/semibold", "color/text", { name: "Net invested value" }));
    const share = frame(bottom, { name: "Share", layout: "v", gap: "space/1", sizingH: "fixed", w: 68 });
    text(share, "Share", "caption/regular", "color/muted");
    const s = frame(share, { name: "Share line", layout: "h", gap: "space/1", sizingH: "hug" });
    rect(s, { name: "Swatch", fill: gain ? "fund/1" : "fund/2", w: 8, h: 8, radius: "shape/full" });
    slot.Share.push(text(s, gain ? "21,81%" : "32,83%", "small/semibold", "color/text", { name: "Share value" }));
    icon(bottom, "chevron", "size/icon-small", "color/muted");
    return f;
  })));
  [...fields, ...lineFields].forEach((n) => prop(n, slot[n]));
  prop("Full name", fullNames); optional("Has full name", fullNames);

  // Month cell: eight strengths of the same two hues, the same eight with a thin line around the month in progress, plus empty
  const months = { m: [], v: [] };
  // each strength with a change that has it: under 0,5%, 1,5%, 3%, and from 3%
  const shown = { empty: "-", "loss-1": "−0,3%", "loss-2": "−1,1%", "loss-3": "−2,2%", "loss-4": "−4,0%", "gain-1": "+0,3%", "gain-2": "+1,1%", "gain-3": "+2,2%", "gain-4": "+4,0%" };
  for (const tone of Object.keys(shown).slice(1)) shown[tone + "-open"] = shown[tone];
  const tones = Object.keys(shown);
  // a cell opens its month's report, so it answers a pointer: one tone is enough to show how
  set("Month cell", [...tones.map((tone) => [tone, "Rest"]), ...LIVE.slice(1).map((state) => ["gain-2", state])].map(([tone, state]) => {
    const f = frame(null, { name: `Tone=${tone}, Interaction=${state}`, w: 45, h: 44, layout: "v", cross: "center", main: "spaceBetween", pad: ["space/1", "space/0"], radius: "shape/sm",
      ...(tone === "empty" ? { fill: "color/surface", stroke: "edge/card" } : { fill: "heat/" + tone.replace("-open", ""), ...(tone.endsWith("-open") ? { stroke: "color/muted" } : {}) }) });
    months.m.push(text(f, "Jan", "caption/regular", "color/text", { name: "Month", align: "center", fill: true }));
    months.v.push(text(f, shown[tone], "caption/semibold", "color/text", { name: "Change" }));
    if (state !== "Rest") add("node.set", { ids: [ref(control(f, "flat", state, { name: "Feedback", w: 45, h: 44, radius: "shape/sm" }))], absolute: true, x: 0, y: 0 });
    add("node.set", { ids: [ref(f)], strokesIncluded: false }); // an edge never moves the words
    return f;
  }), 9);
  prop("Month", months.m); prop("Change", months.v);

  barPieces();

  // Mover row (monthly change, by fund): a gain grows right from zero, a loss left. The row that sums the rest opens the month's report.
  // A row that opens its fund answers like every flat control. The tint reaches 8px past the words, so nothing moves.
  const mover = { Name: [], Amount: [], Percent: [] };
  set("Mover row", [["Fund", LIVE], ["Report", LIVE]].flatMap(([opens, states]) => ["Gain", "Loss"].flatMap((result) => states.map((state) => {
    const up = result === "Gain", fund = opens === "Fund", tone = up ? "color/gain" : "color/loss";
    const mr = frame(null, { name: `Result=${result}, Opens=${opens}, Interaction=${state}`, w: 296, layout: "v", gap: "space/2" });
    if (state !== "Rest") add("node.set", { ids: [ref(control(mr, "flat", state, { name: "Feedback", w: 312, h: 54, radius: "shape/sm" }))], absolute: true, x: -8, y: -8 });
    const mh = frame(mr, { name: "Top line", layout: "h", gap: "space/2" });
    mover.Name.push(text(mh, fund ? "Global Equity" : "5 others", "small/regular", "color/text", { name: "Name", fill: true }));
    mover.Amount.push(text(mh, fund ? (up ? "+8,91€" : "−181,39€") : up ? "+14,01€" : "−18,57€", "small/semibold", tone, { name: "Amount" }));
    if (fund) { // a sum has no percentage, so its amount stands at the edge
      mover.Percent.push(text(mh, up ? "+0,04%" : "−0,72%", "caption/regular", "color/muted", { name: "Percent", w: 48, align: "right" }));
      icon(mh, "chevron", "size/icon-small", "color/muted");
    }
    const bar = frame(mr, { name: "Bar", layout: "h", gap: "space/1" });
    const left = frame(bar, { name: "Loss side", layout: "h", h: 6, main: "max", fill: "well/fill", radius: "shape/full" });
    rect(bar, { name: "Zero", fill: "color/muted", w: 4, h: 12, radius: "shape/full" });
    const right = frame(bar, { name: "Gain side", layout: "h", h: 6, fill: "well/fill", radius: "shape/full" });
    rect(up ? right : left, { name: "Fill", fill: tone, w: 100, h: 6, radius: "shape/full" });
    return mr;
  }))), 4);
  for (const [name, layers] of Object.entries(mover)) prop(name, layers);

  // Fund legend
  const fl = frame(null, { name: "Fund legend", w: 140, layout: "v", gap: "space/1" });
  const fn = text(fl, "Global Equity", "small/regular", "color/text", { name: "Name", fill: true });
  const slots = [["Invested", [2, 4], "caption/regular", "color/muted"], ["Value", [], "small/semibold", "color/text"]].map(([name, dash, style, color]) => {
    const k = frame(fl, { name: name + " line", layout: "h", gap: "space/1" });
    line(k, name + " key", "M0 0 L14 0", "fund/1", 2, { dashes: dash });
    return text(k, name === "Invested" ? "17˙610,00€" : "25˙185,81€", style, color, { name });
  });
  single("Fund legend", fl); prop("Name", [fn]); prop("Invested", [slots[0]]); prop("Value", [slots[1]]);

  // Sheet header legend item (performance chart)
  const lg = frame(null, { name: "Series figure", w: 148, layout: "v", gap: "space/1" });
  const lk = frame(lg, { name: "Key", layout: "h", gap: "space/2" });
  line(lk, "Key line", "M0 0 L24 0", "color/accent", 2.5);
  const ll = text(lk, "Portfolio value", "caption/regular", "color/muted", { name: "Series" });
  const lv = text(lg, "115˙461,89€", "title/semibold", "color/text", { name: "Amount" });
  single("Series figure", lg); prop("Series", [ll]); prop("Amount", [lv]);

  // Navigation
  const nav = (parent, label, ic, on, tab) => instance(parent, C["Nav item"], { Item: label + (on === "Folded" ? " folded" : ""), Place: tab ? "Tab" : "Sidebar", Current: on === "Holds" ? on : on ? "Yes" : "No", Label: label }, { sizingH: "fill" });
  const bars = ["Portfolio", "Expenses", "Activity", "Import", "Your data"];
  // Folded: Reports is folded away while it is the page shown. Over the page: hidden, and brought out from the edge.
  set("Sidebar", ["Portfolio", "Reports", ...bars.slice(1), "Reports folded", "Reports over the page"].map((name) => {
    const folded = name === "Reports folded", over = name === "Reports over the page", current = folded || over ? "Reports" : name;
    const sb = frame(null, { name: "Current=" + name, w: 208, h: 900, layout: "v", gap: "space/2", pad: "space/3", ...glass, ...(over ? { fill: "color/surface", depth: "float" } : {}) });
    const brand = frame(sb, { name: "Brand", layout: "h", main: over ? "min" : "center", gap: "space/2", pad: ["space/0", over ? "space/1" : "space/0", "space/3", over ? "space/2" : "space/0"] });
    brandMark(brand);
    if (over) { // the name gives its place to the button that keeps the sidebar
      frame(brand, { name: "Room", layout: "h", h: 24 });
      instance(brand, C["Icon button"], { Icon: "sidebar-closed" });
    } else text(brand, "FolioDash", "title/semibold", "color/text");
    ITEMS.slice(0, 4).forEach(([l, i]) => {
      nav(sb, l, i, l === "Portfolio" && folded ? "Folded" : l === "Portfolio" && current === "Reports" ? "Holds" : l === current, false);
      if (l === "Portfolio" && !folded) nav(sb, "Reports", null, current === "Reports", false);
    });
    const spacer = frame(sb, { name: "Spacer", layout: "h", h: 344 });
    add("node.set", { ids: [ref(spacer)], sizingV: "fill" });
    rect(frame(sb, { name: "Divider room", layout: "v", pad: ["space/0", "space/0", "space/2", "space/0"] }), { name: "Divider", fill: "edge/card", w: 176, h: 1, sizingH: "fill" });
    nav(sb, "Your data", "link", current === "Your data", false);
    instance(frame(sb, { name: "Legal", layout: "h", pad: ["space/1", "space/1"] }), C.Link, { Kind: "Legal", Label: "Privacy policy" });
    return sb;
  }), 2);

  // Phone dock: a floating sheet, inset from the screen edges by the page padding. 16 outer, 4 gap, 12 chip.
  set("Tab bar", bars.map((current) => {
    const tb = frame(null, { name: "Current=" + current, w: 358, layout: "h", gap: "space/0", pad: "space/1", ...glass, depth: "float" });
    ITEMS.forEach(([l, i]) => nav(tb, l, i, l === current, true));
    return tb;
  }), 1);

  set("Privacy button", STATES.map((state) => {
    const f = control(null, "raised", state, { name: "Interaction=" + state, w: 176, h: 40, ...centered, gap: "space/2", radius: "shape/md" });
    icon(f, "eye", "size/icon", "color/text");
    text(f, "Amounts shown", "small/semibold", "color/text", { name: "Label" });
    return f;
  }));

  // One header for both widths, on the same sheet. Desktop: 16 around the controls, 8 within a group, 16 between groups.
  // Phone: 16 outer, 4 gap, 12 control, so the corners nest; 40px controls take a 44px hit box in the app.
  const titles2 = [];
  headerChips();
  // Status=Shown is the same bar while the data's home asks something: a chip in the row, or on a phone a line under the title.
  // Small is a phone up to 336px wide, whose theme switch is one button.
  // Updated is the chip of a version that just arrived; a phone has no room for it.
  const places = ["Desktop", "Phone"].flatMap((place) => ["No", "Yes"].flatMap((back) => ["None", "Shown", ...(place === "Phone" ? ["Small"] : [])].map((status) => [place, back, status])));
  set("Top bar", [...places, ["Desktop", "No", "Updated"]].map(([place, back, status]) => {
    const phone = place === "Phone", within = phone ? "space/1" : "space/2", small = status === "Small", line = phone && status !== "None";
    const box = { name: `Place=${place}, Back=${back}, Status=${status}`, w: small ? 280 : phone ? 358 : 1153 };
    const row = { ...(line ? {} : { h: phone ? 48 : 72 }), layout: "h", gap: phone ? "space/1" : "space/3", pad: phone ? [line ? "space/1" : "space/0", "space/1"] : ["space/0", "space/3"] };
    const outer = frame(null, { ...box, ...row, ...glass });
    const group = (name) => frame(outer, { name, layout: "h", sizingH: "hug", gap: within });
    if (!phone || back === "Yes") {
      const lead = group("Leading");
      if (!phone) instance(lead, C["Icon button"], { Icon: "panel" }, { name: "Sidebar" });
      if (back === "Yes") instance(lead, C["Icon button"], { Icon: "chevron-left" });
    }
    const heading = frame(outer, { name: "Heading", layout: line ? "v" : "h", pad: ["space/0", "space/0", "space/0", !phone ? "space/0" : "space/2"] });
    titles2.push(text(heading, "Portfolio", phone ? "body/semibold" : "title/semibold", "color/text", { name: "Title", fill: true }));
    if (line) instance(heading, C["Status line"], { Label: "Reconnect with Google" });
    else if (status === "Shown") instance(outer, C["Status chip"], { Label: "Reconnect with Google" });
    const actions = group("Actions");
    if (status === "Updated") instance(actions, C["Update chip"]);
    instance(actions, C["Theme switch"], { Words: small ? "One" : phone ? "No" : "Yes" }); // set once and rarely touched, so it sits furthest from the corner
    if (!phone) instance(actions, C["Icon button"], { Icon: "refresh" }); // a phone refreshes the page instead
    if (phone) instance(actions, C["Icon button"], { Icon: "eye" }, { name: "Privacy" });
    else instance(actions, C["Privacy button"], {}, { width: 176 });
    return outer;
  }), 1);
  prop("Title", titles2);
  popupParts();
  readingParts();
  expenseParts(track);
  activityParts(track);
  importParts();
  fundParts();
  reportParts();
  trailParts();
  factParts();
  expenseStateParts();
}
// Expenses: what the day form, the week and the record are made of.
export const fundCount = held.length;
