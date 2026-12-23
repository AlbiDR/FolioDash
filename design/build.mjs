// npm run build:design  ->  build/foliodash.figcraft and a picture of each page. The file is rebuilt from nothing every time.
import { rmSync, existsSync, readdirSync, renameSync } from "node:fs";
import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { DESIGN as FINAL, LIVE, out, tool } from "./paths.mjs";
import { add, ref, commands, foundations, drawMasters, exec, text, instance } from "./file/lib.mjs";
import { documentParts } from "./file/document.mjs";
import { indexPage, guidesPage, orderPages, sectionPages, linkIndex, writeIndex } from "./file/organize.mjs";
import { keepHandEdits, stamp } from "./file/hand-edits.mjs";
import { components, C, columns } from "./parts/components.mjs";
import { stateParts } from "./parts/parts-states.mjs";
import { boards } from "./screens/wrong.mjs";
import { GROUPS, titles, layoutComponents } from "./parts/catalog.mjs";
import { fixes } from "./screens/sections.mjs";
import * as portfolioScreen from "./screens/portfolio.mjs";
import * as expensesScreen from "./screens/expenses.mjs";
import * as activityScreen from "./screens/activity.mjs";
import * as fundScreen from "./screens/fund.mjs";
import * as monthsScreen from "./screens/months.mjs";
import * as historyScreen from "./screens/import-history.mjs";
import * as checkpointsScreen from "./screens/checkpoints.mjs";
import * as importScreen from "./screens/import.mjs";
import * as yourDataScreen from "./screens/your-data.mjs";
import { popups } from "./screens/popups.mjs";
import { start, checklist, foundationsPage, statesPage } from "./file/pages.mjs";
import { screens } from "./file/inventory.mjs";
import { drawSignedIn, placeSignedIn } from "./screens/signed-in/index.mjs";

// built aside, and swapped in only when whole: the app may have FINAL open, and parts stay piled up until the last step
const FILE = out("foliodash.building.figcraft");
if (!existsSync(LIVE)) throw new Error(`no live pictures in ${LIVE}: see "Live pictures" in design/README.md`);

const made = []; // [page name, frame refs]
add("page.rename", { id: 1, name: "Start here" });
foundations();
start(boards);
add("page.add", { name: "Foundations" });
made.push(["Foundations", foundationsPage()]);
add("page.add", { name: "Icons" });
drawMasters();
add("page.add", { name: "Components" });
components();
stateParts();
documentParts();
const captions = titles();
add("page.add", { name: "States" });
made.push(["States", statesPage()]);
for (const b of boards) { add("page.add", { name: b.name }); made.push([b.name, b.draw()]); } // what goes wrong or is empty
add("page.add", { name: "Index" });
made.push(["Index", indexPage(C)]);
add("page.add", { name: "Guides" });
made.push(["Guides", guidesPage()]);
const SCREENS = { Portfolio: { ...portfolioScreen, popups }, Expenses: expensesScreen, Fund: fundScreen, "Month by month": monthsScreen, Activity: activityScreen, Import: importScreen, "Import history": historyScreen, Checkpoints: checkpointsScreen, "Your data": yourDataScreen };
const designed = {};
const signedIn = {};
let sidebar, navbar, header;
// every screen's title, as its header shows it: [title, live capture, has back]
const TITLES = [["Portfolio", "Portfolio"], ["Work expenses", "Expenses"], ["Activity", "Activity"], ["Add a statement", "Import"], ["Import history", "Import history"], ["Your data", "Your data"],
  ["Global Equity", "Fund", true], ["Checkpoints", "Checkpoints", true], ["Month by month", "Month by month", true]];
const pairs = {}; // per drawn screen: its popups and the headings above each column
for (const sc of screens) {
  add("page.add", { name: sc.page });
  const draw = SCREENS[sc.page];
  const designs = draw ? [draw.phone(0), draw.desktop(440)] : [];
  if (sc.page === "Sidebar") {
    const head = (s) => text(null, s, "lead/semibold", "color/text");
    const states = ["Portfolio", "Expenses", "Activity", "Import", "Your data"].map((current) => instance(null, C.Sidebar, { Current: current }));
    sidebar = { states, heads: ["Live today", "Proposal, one for each place you can be", "Live today, dark"].map(head) };
  }
  if (sc.page === "Navbar") {
    const head = (s) => text(null, s, "lead/semibold", "color/text");
    const states = ["Portfolio", "Expenses", "Activity", "Import", "Your data"].map((current) => instance(null, C["Tab bar"], { Current: current }));
    navbar = { states, heads: ["Live today", "Proposal, one for each place you can be", "Live today, dark"].map(head) };
  }
  if (sc.page === "Header") {
    const head = (s) => text(null, s, "lead/semibold", "color/text");
    const bars = TITLES.map(([Title, live, back]) => {
      const props = { Back: back ? "Yes" : "No", Title };
      return { live, phone: instance(null, C["Top bar"], { Place: "Phone", ...props }), desktop: instance(null, C["Top bar"], props) };
    });
    header = { bars, heads: ["Live today", "Proposal", "Live today", "Proposal", "Live today, dark"].map(head) };
  }
  if (draw) {
    const popups = draw.popups?.() ?? [];
    const head = (s) => text(null, s, "lead/semibold", "color/text");
    pairs[sc.page] = { popups, heads: ["Live today", "Proposal", "Live today", "Proposal", "Live today, dark"].map(head), titles: popups.map((p) => head(p.title)) };
  }
  if (draw) designed[sc.page] = designs;
  signedIn[sc.page] = drawSignedIn(sc.page);
  made.push([sc.page, [...designs, checklist(sc)]]);
}

rmSync(FILE, { force: true });
const results = exec(FILE, [{ command: "command.batch", params: { commands } }], { fresh: true })[0].result;
const id = (r) => { const i = commands.findIndex((c) => c.as === r); if (i < 0) throw new Error("no result " + r); return results[i].id; };
const pages = () => exec(FILE, [{ command: "page.list" }], { save: false })[0].result;
const onPage = (name) => ({ command: "page.select", params: { id: pages().find((p) => p.name === name).id } });
const get = (on, ids) => exec(FILE, [on, ...ids.map((i) => ({ command: "node.get", params: { id: i } }))], { save: false }).slice(1).map((r) => r.result);

// per-instance colors and widths
const portfolio = onPage("Portfolio");
const found = exec(FILE, [portfolio, ...fixes.map((f) => (f.find ? { command: "node.find", params: { root: id(f.of), ...f.find } } : { command: "page.list" }))], { save: false }).slice(1);
exec(FILE, [portfolio, ...fixes.flatMap((f, i) => (f.props
  ? found[i].result.ids.map((one) => ({ command: "instance.setProperties", params: { ids: [one], properties: f.props } }))
  : [{ command: "node.set", params: { ids: f.find ? found[i].result.ids : [id(f.of)], ...f.set } }]))]);

// side-by-side cards share the tallest height; the row with the graphite card is left alone, so that card hugs on every screen
for (const [screen, design] of Object.entries(designed)) {
  const portfolio = onPage(screen);
  const row = exec(FILE, [portfolio, { command: "node.find", params: { root: id(design[1]), name: "Trends", type: "FRAME" } }], { save: false })[1].result.ids[0];
  if (!row) continue; // not every screen has side-by-side cards
  const boxes = get(portfolio, get(portfolio, [row])[0].children.map((c) => c.id ?? c));
  const height = Math.max(...boxes.map((b) => b.height));
  exec(FILE, [portfolio, ...boxes.map((b) => ({ command: "node.set", params: { ids: [b.id], sizingV: "fixed", height } }))]);
}
for (const [screen, design] of Object.entries(designed)) exec(FILE, [onPage(screen), { command: "node.set", params: { ids: [id(design[0])], name: "Phone" } }, { command: "node.set", params: { ids: [id(design[1])], name: "Desktop" } }]);

// A drawn screen is judged against the live one, so every proposal has its live view immediately to its left.
function sideBySide(on, sc, [phoneRef, desktopRef, sheetRef], { popups, heads, titles }) {
  const slug = sc.live.toLowerCase().replaceAll(" ", "-"), views = out("live-views/" + slug);
  split(sc, views, 224, 1185, { HEADER: "cut" });
  const place = (nodeId, x, y, more = {}) => exec(FILE, [on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } }]);
  const live = (file, name, x, y) => {
    if (!existsSync(`${views}/${file}.svg`)) return 0; // the capture has no view of this popup
    const got = exec(FILE, [on, { command: "file.import", params: { path: `${views}/${file}.svg`, x, y } }])[1].result;
    place(got.id, x, y, { name: "Live today, " + name, locked: true });
    return get(on, [got.id])[0].height;
  };
  const size = (nodeId) => get(on, [nodeId])[0].height;
  const X = [0, 430, 950, 2430]; // desktop columns are the content alone; the sidebar and header have their own pages // live phone, proposal phone, live desktop, proposal desktop
  X.forEach((x, i) => place(id(heads[i]), x, -48));
  place(id(sheetRef), -440, 0);
  let y = Math.max(live("phone-light", "phone", X[0], 0), live("desktop-light", "desktop", X[2], 0), size(id(phoneRef)), size(id(desktopRef)));
  place(id(phoneRef), X[1], 0);
  place(id(desktopRef), X[3], 0);
  popups.forEach((p, i) => {
    y += 160;
    place(id(titles[i]), 0, y - 48);
    const key = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, ""); // the capture's own group ids
    const tall = Math.max(live("phone-light-popup-" + key, "phone popup", X[0], y), live("desktop-light-popup-" + key, "desktop popup", X[2], y), size(id(p.phone)), size(id(p.desktop)));
    place(id(p.phone), X[1], y);
    place(id(p.desktop), X[3], y);
    y += tall;
  });
  y += 240;
  place(id(heads[4]), 0, y - 48);
  return y + Math.max(live("phone-dark", "phone, dark", X[0], y), live("desktop-dark", "desktop, dark", X[2], y));
}

function split(sc, views, x, w, env = {}) {
  const slug = sc.live.toLowerCase().replaceAll(" ", "-");
  execFileSync("python3", [tool("split.py"), `${LIVE}/${sc.live}/${slug}-live.svg`, views, String(x), String(w)], { env: { ...process.env, ...env } });
}
function sidebarPage(on, sc, sheetRef) {
  const views = out("live-views/sidebar");
  split(sc, views, 0, 224);
  const place = (nodeId, x, y, more = {}) => exec(FILE, [on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } }]);
  const live = (file, name, x) => {
    const got = exec(FILE, [on, { command: "file.import", params: { path: `${views}/${file}.svg`, x, y: 0 } }])[1].result;
    place(got.id, x, 0, { name: "Live today, " + name, locked: true });
    return get(on, [got.id])[0].height;
  };
  const height = live("desktop-light", "sidebar", 0);
  sidebar.states.forEach((s, i) => place(id(s), 280 + i * 240 + 16, 16, { height: height - 32 }));
  live("desktop-dark", "sidebar, dark", 1560);
  [0, 296, 1560].forEach((x, i) => place(id(sidebar.heads[i]), x, -48));
  place(id(sheetRef), -440, 0);
}

// the phone's bottom navigation, the counterpart of the sidebar
function navbarPage(on, sc, sheetRef) {
  const views = out("live-views/navbar");
  split(sc, views, 0, 390, { ONLY_BAR: "1" });
  const place = (nodeId, x, y, more = {}) => exec(FILE, [on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } }]);
  const live = (file, name, x) => {
    const got = exec(FILE, [on, { command: "file.import", params: { path: `${views}/${file}.svg`, x, y: 0 } }])[1].result;
    place(got.id, x, 0, { name: "Live today, " + name, locked: true });
  };
  live("phone-light", "navbar", 0);
  navbar.states.forEach((s, i) => place(id(s), 486, i * 72, { width: 358 })); // 16 in from each side of a 390 phone
  live("phone-dark", "navbar, dark", 940);
  [0, 470, 940].forEach((x, i) => place(id(navbar.heads[i]), x, -48));
  place(id(sheetRef), -440, 0);
}

// the header, like the two bars, is drawn once here and left off every screen
function headerPage(on, sheetRef) {
  const place = (nodeId, x, y, more = {}) => exec(FILE, [on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } }]);
  const views = header.bars.map(({ live }) => {
    const slug = live.toLowerCase().replaceAll(" ", "-"), dir = out("live-views/header/" + slug);
    split({ live }, dir, 224, 1185, { HEADER: "only" });
    return dir;
  });
  const picture = (i, file, name, x, y) => {
    const got = exec(FILE, [on, { command: "file.import", params: { path: `${views[i]}/${file}.svg`, x, y } }])[1].result;
    place(got.id, x, y, { name: `Live today, ${header.bars[i].live} ${name}`, locked: true });
  };
  const X = [0, 430, 950, 2430], ROW = 120; // the same columns as the screen pages
  X.forEach((x, i) => place(id(header.heads[i]), x, -48));
  header.bars.forEach((bar, i) => {
    const y = i * ROW; // each proposal is centered on the live header beside it
    picture(i, "phone-light", "header, phone", X[0], y);
    place(id(bar.phone), X[1] + 16, y + 4, { width: 358 });
    picture(i, "desktop-light", "header, desktop", X[2], y);
    place(id(bar.desktop), X[3] + 16, y + 12, { width: 1153 });
  });
  const dark = header.bars.length * ROW + 120;
  place(id(header.heads[4]), 0, dark - 48);
  header.bars.forEach((_, i) => {
    picture(i, "phone-dark", "header, phone, dark", X[0], dark + i * ROW);
    picture(i, "desktop-dark", "header, desktop, dark", X[2], dark + i * ROW);
  });
  place(id(sheetRef), -440, 0);
}

// lay out each page left to right, then the picture of the live screen with its popups under it
for (const [name, refs] of made) {
  const on = onPage(name);
  const sc = screens.find((s) => s.page === name);
  if (pairs[name]) {
    const top = sideBySide(on, sc, refs, pairs[name]);
    placeSignedIn({ FILE, exec, get, on, id, made: signedIn[name] ?? [], top, x: [430, 2430] });
    continue;
  }
  if (name === "Sidebar") { sidebarPage(on, sc, refs[0]); continue; }
  if (name === "Navbar") { navbarPage(on, sc, refs[0]); continue; }
  if (name === "Header") { headerPage(on, refs[0]); continue; }
  const boxes = get(on, refs.map(id));
  let x = 0;
  exec(FILE, [on, ...boxes.map((b) => { const c = { command: "node.set", params: { ids: [b.id], x, y: 0 } }; x += b.width + 80; return c; })]);
  if (!sc) continue;
  const dir = `${LIVE}/${sc.live}`;
  const slug = readdirSync(dir).find((f) => f.endsWith("-live.svg"));
  const popups = existsSync(`${dir}/popups`) ? readdirSync(`${dir}/popups`).filter((f) => f.endsWith(".svg")).map((f) => `popups/${f}`) : [];
  let y = 0;
  for (const file of [slug, ...popups]) {
    const got = exec(FILE, [on, { command: "file.import", params: { path: `${dir}/${file}`, x, y } }])[1].result;
    const label = file === slug ? "Live today" : "Live today, " + file.split("--")[1].replace(".svg", "").replaceAll("-", " ");
    exec(FILE, [on, { command: "node.set", params: { ids: [got.id], name: label, x, y, locked: true } }]);
    y += get(on, [got.id])[0].height + 80;
  }
}

layoutComponents({ FILE, exec, get, on: onPage("Components"), id, captions, C, columns });
// the canvas follows the Theme switch too, or the labels sitting on it vanish in dark
const sheets = pages();
exec(FILE, (sheets.pages ?? sheets).filter((p) => !p.name.startsWith("-")).map((p) => ({ command: "page.setBackground", params: { id: p.id, color: { $var: "canvas/page" } } })));
execFileSync("figcraft-cli", ["convert", FILE, out("layout.json")]);
execFileSync("python3", [tool("layout-check.py"), out("layout.json")], { stdio: "inherit" });
rmSync(out("layout.json"));
orderPages({ FILE, exec, pages, boards });
linkIndex({ FILE, exec, id, home: sectionPages({ FILE, exec, pages, boards }) });
exec(FILE, [onPage("Start here")]);
writeIndex({ FILE, exec, out, boards });
rmSync(FILE + ".commands.json", { force: true });
keepHandEdits(FINAL);
renameSync(FILE, FINAL);
stamp(FINAL);

// each picture only reads the finished file, so they are drawn several at a time
const pictures = [["Start here", "start"], ["Index", "index"], ["Guides", "guides"], ["Foundations", "foundations"], ["Icons", "icons"], ["Components", "components"], ["States", "states"], ["Portfolio", "portfolio"], ["Sidebar", "sidebar"], ["Navbar", "navbar"], ["Header", "header"], ["Expenses", "expenses"], ["Activity", "activity"], ["Import", "import"], ["Import history", "import-history"], ["Checkpoints", "checkpoints"], ["Fund", "fund"], ["Month by month", "month-by-month"], ["Your data", "your-data"], ...boards.map((b) => [b.name, b.name.toLowerCase().replaceAll(" ", "-")])];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let next; (next = pictures.shift());) await promisify(execFile)("figcraft-cli", ["render", FINAL, "--page", next[0], "--out", out(next[1] + ".png")]);
}));
console.log("built", FINAL);
