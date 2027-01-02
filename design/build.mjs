// npm run build:design  ->  build/foliodash.figcraft and a picture of each page. Only pages that changed are drawn again
// (file/drawn.mjs) and photographed again (file/pictures.mjs); `npm run build:design -- --fresh` starts from nothing.
import { rmSync, existsSync, readFileSync, renameSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { DESIGN as FINAL, LIVE, REPO, out, tool } from "./paths.mjs";
import { add, ref, commands, foundations, drawMasters, exec, later, write, picture, text, instance } from "./file/lib.mjs";
import { documentParts, withPages } from "./file/document.mjs";
import { indexPage, guidesPage, orderPages, sectionPages, linkIndex, writeIndex, usage, fillUses } from "./file/organize.mjs";
import { draw } from "./file/drawn.mjs";
import { looks, takePictures } from "./file/pictures.mjs";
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
import * as reportsScreen from "./screens/reports.mjs";
import * as reportScreen from "./screens/report.mjs";
import * as historyScreen from "./screens/import-history.mjs";
import * as checkpointsScreen from "./screens/checkpoints.mjs";
import * as importScreen from "./screens/import.mjs";
import * as yourDataScreen from "./screens/your-data.mjs";
import { popups } from "./screens/popups.mjs";
import { start, checklist, foundationsPage, statesPage } from "./file/pages.mjs";
import { screens } from "./file/inventory.mjs";
import { drawSignedIn, placeSignedIn } from "./screens/signed-in/index.mjs";

// built aside, and swapped in only when whole: the app may have FINAL open, and parts stay piled up until the last step
const FRESH = process.argv.includes("--fresh");
const FILE = out("foliodash.building.figcraft");
if (!existsSync(LIVE + "/live.json")) throw new Error(`no live pictures in ${LIVE}: run npm run capture:live`);
const LIVE_SET = JSON.parse(readFileSync(LIVE + "/live.json", "utf8"));
if (LIVE_SET.app !== execFileSync("git", ["rev-parse", "HEAD:src"], { cwd: REPO, encoding: "utf8" }).trim()) console.log("The app has changed since the live pictures were taken. npm run capture:live takes them again.");
const livePath = (screen, file) => `${screen.toLowerCase().replaceAll(" ", "-")}/${file}.png`;
const popupFile = (device, title) => `${device}-light-popup-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-+$/, "")}`; // as capture-live.ts names them
/** Places one live picture and gives back its height, or 0 when there is none. */
function livePicture(on, screen, file, name, x, y) {
  const path = livePath(screen, file), size = LIVE_SET.pictures[path];
  return size ? picture(on, `${LIVE}/${path}`, "Live today, " + name, x, y, size) : 0;
}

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
const SCREENS = { Portfolio: { ...portfolioScreen, popups }, Expenses: expensesScreen, Fund: fundScreen, Reports: reportsScreen, Report: reportScreen, Activity: activityScreen, Import: importScreen, "Import history": historyScreen, Checkpoints: checkpointsScreen, "Your data": yourDataScreen };
const designed = {};
const signedIn = {};
let sidebar, navbar, header;
// every screen's title, as its header shows it: [title, live capture, has back]
const TITLES = [["Portfolio", "Portfolio"], ["Work expenses", "Expenses"], ["Activity", "Activity"], ["Add a statement", "Import"], ["Import history", "Import history"], ["Your data", "Your data"],
  ["Global Equity", "Fund", true], ["Checkpoints", "Checkpoints", true], ["Reports", "Reports", true], ["October 2026", "Report", true]];
const pairs = {}; // per drawn screen: its popups and the headings above each column
for (const sc of screens) {
  add("page.add", { name: sc.page });
  const draw = SCREENS[sc.page];
  const designs = draw ? [draw.phone(0), draw.desktop(440)] : [];
  if (sc.page === "Sidebar") {
    const head = (s) => text(null, s, "lead/semibold", "color/text");
    const states = ["Portfolio", "Reports", "Expenses", "Activity", "Import", "Your data", "Reports folded", "Reports over the page"].map((current) => instance(null, C.Sidebar, { Current: current }));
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
    header = { bars, heads: ["Live today", "Proposal", "Live today", "Proposal", "Live today, dark", "Live today, dark"].map(head) };
  }
  if (draw) {
    const popups = draw.popups?.() ?? [];
    const head = (s) => text(null, s, "lead/semibold", "color/text");
    pairs[sc.page] = { popups, heads: ["Live today", "Proposal", "Live today", "Proposal", "Live today, dark", "Live today, dark"].map(head), titles: popups.map((p) => head(p.title)),
      columns: popups.map((p) => ["phone", "desktop"].flatMap((device) => [LIVE_SET.pictures[livePath(sc.live, popupFile(device, p.title))] ? "Live today" : null, "Proposal"])
        .map((s) => s && text(null, s, "small/semibold", "color/muted", { name: "Column: " + s }))) };
  }
  if (draw) designed[sc.page] = designs;
  signedIn[sc.page] = drawSignedIn(sc.page);
  made.push([sc.page, [...designs, checklist(sc)]]);
}

rmSync(FILE, { force: true });
const ids = draw(commands, { fresh: FRESH });
const id = (r) => { if (!(r in ids)) throw new Error("no result " + r); return ids[r]; };
const pages = () => exec(FILE, [{ command: "page.list" }])[0].result;
const onPage = (name) => ({ command: "page.select", params: { id: pages().find((p) => p.name === name).id } });
const get = (on, ids) => exec(FILE, [on, ...ids.map((i) => ({ command: "node.get", params: { id: i } }))]).slice(1).map((r) => r.result);

// per-instance colors and widths
const portfolio = onPage("Portfolio");
const found = exec(FILE, [portfolio, ...fixes.map((f) => (f.find ? { command: "node.find", params: { root: id(f.of), ...f.find } } : { command: "page.list" }))]).slice(1);
for (const [i, f] of fixes.entries()) if (f.find && !found[i].result.ids.length) throw new Error(`Nothing to change: ${JSON.stringify(f.find)}`);
exec(FILE, [portfolio, ...fixes.flatMap((f, i) => (f.props
  ? found[i].result.ids.map((one) => ({ command: "instance.setProperties", params: { ids: [one], properties: f.props } }))
  : [{ command: "node.set", params: { ids: f.find ? found[i].result.ids : [id(f.of)], ...f.set } }]))]);

// side-by-side cards share the tallest height; a deep card puts its spare height above the figure
for (const [screen, design] of Object.entries(designed)) {
  const portfolio = onPage(screen);
  const find = (root, name) => ({ command: "node.find", params: { root, name, type: "FRAME" } });
  const rows = exec(FILE, [portfolio, find(id(design[1]), "Hero"), find(id(design[1]), "Trends")]).slice(1).flatMap((r) => r.result.ids);
  for (const row of rows) { // not every screen has side-by-side cards
    const boxes = get(portfolio, get(portfolio, [row])[0].children.map((c) => c.id ?? c));
    const height = Math.max(...boxes.map((b) => b.height));
    const tops = exec(FILE, [portfolio, ...boxes.map((b) => find(b.id, "Stratum 0"))]).slice(1).flatMap((r) => r.result.ids);
    later(portfolio, ...boxes.map((b) => ({ command: "node.set", params: { ids: [b.id], sizingV: "fixed", height } })));
    if (tops.length) later({ command: "node.set", params: { ids: tops, sizingV: "fill" } });
  }
}
for (const [screen, design] of Object.entries(designed)) exec(FILE, [onPage(screen), { command: "node.set", params: { ids: [id(design[0])], name: "Phone" } }, { command: "node.set", params: { ids: [id(design[1])], name: "Desktop" } }]);

// A drawn screen is judged against the live one, so every proposal has its live view immediately to its left.
function sideBySide(on, sc, [phoneRef, desktopRef, sheetRef], { popups, heads, titles, columns }) {
  const place = (nodeId, x, y, more = {}) => later(on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } });
  const live = (file, name, x, y) => livePicture(on, sc.live, file, name, x, y);
  const size = (nodeId) => get(on, [nodeId])[0].height;
  // live phone, proposal phone, live desktop, proposal desktop: 40 between each pair. Desktop columns are the content alone (1185);
  // a desktop popup is photographed with the page behind it (1440), so its proposal stands further right.
  const X = [0, 430, 950, 2175], POPUP_X = 2430;
  X.forEach((x, i) => place(id(heads[i]), x, -48));
  place(id(sheetRef), -440, 0);
  let y = Math.max(live("phone-light", "phone", X[0], 0), live("desktop-light", "desktop", X[2], 0), size(id(phoneRef)), size(id(desktopRef)));
  place(id(phoneRef), X[1], 0);
  place(id(desktopRef), X[3], 0);
  popups.forEach((p, i) => {
    y += 200;
    place(id(titles[i]), 0, y - 72);
    columns[i].forEach((c, n) => c && place(id(c), n === 3 ? POPUP_X : X[n], y - 32));
    const tall = Math.max(live(popupFile("phone", p.title), "phone popup", X[0], y), live(popupFile("desktop", p.title), "desktop popup", X[2], y), size(id(p.phone)), size(id(p.desktop)));
    place(id(p.phone), X[1], y);
    place(id(p.desktop), POPUP_X, y);
    y += tall;
  });
  y += 240;
  place(id(heads[4]), X[0], y - 48);
  place(id(heads[5]), X[2], y - 48);
  return y + Math.max(live("phone-dark", "phone, dark", X[0], y), live("desktop-dark", "desktop, dark", X[2], y));
}

function sidebarPage(on, sc, sheetRef) {
  const place = (nodeId, x, y, more = {}) => later(on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } });
  const height = livePicture(on, sc.live, "desktop-light-navigation", "sidebar", 0, 0);
  sidebar.states.forEach((s, i) => place(id(s), 264 + i * 240, 16, { height: height - 32 }));
  const dark = 264 + sidebar.states.length * 240 + 96; // after the last state
  livePicture(on, sc.live, "desktop-dark-navigation", "sidebar, dark", dark, 0);
  [0, 264, dark].forEach((x, i) => place(id(sidebar.heads[i]), x, -48));
  place(id(sheetRef), -440, 0);
}

// the phone's bottom navigation, the counterpart of the sidebar
function navbarPage(on, sc, sheetRef) {
  const place = (nodeId, x, y, more = {}) => later(on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } });
  livePicture(on, sc.live, "phone-light-navigation", "navbar", 0, 0);
  navbar.states.forEach((s, i) => place(id(s), 398, i * 72, { width: 358 })); // 16 in from each side of a 390 phone
  livePicture(on, sc.live, "phone-dark-navigation", "navbar, dark", 940, 0);
  [0, 398, 940].forEach((x, i) => place(id(navbar.heads[i]), x, -48));
  place(id(sheetRef), -440, 0);
}

// the header, like the two bars, is drawn once here and left off every screen
function headerPage(on, sheetRef) {
  const place = (nodeId, x, y, more = {}) => later(on, { command: "node.set", params: { ids: [nodeId], x, y, ...more } });
  const live = (i, file, name, x, y) => livePicture(on, header.bars[i].live, file + "-header", `${header.bars[i].live} ${name}`, x, y);
  const X = [0, 398, 950, 2175], ROW = 120; // 40 between a live bar and its proposal
  X.forEach((x, i) => place(id(header.heads[i]), x, -48));
  header.bars.forEach((bar, i) => {
    const y = i * ROW; // each proposal is centered on the live header beside it
    live(i, "phone-light", "header, phone", X[0], y);
    place(id(bar.phone), X[1], y + 4, { width: 358 });
    live(i, "desktop-light", "header, desktop", X[2], y);
    place(id(bar.desktop), X[3], y + 12, { width: 1153 });
  });
  const dark = header.bars.length * ROW + 120;
  place(id(header.heads[4]), 0, dark - 48);
  place(id(header.heads[5]), X[2], dark - 48);
  header.bars.forEach((_, i) => {
    live(i, "phone-dark", "header, phone, dark", X[0], dark + i * ROW);
    live(i, "desktop-dark", "header, desktop, dark", X[2], dark + i * ROW);
  });
  place(id(sheetRef), -440, 0);
}

// lay out each page left to right, then the picture of the live screen with its popups under it
for (const [name, refs] of made) {
  const on = onPage(name);
  const sc = screens.find((s) => s.page === name);
  if (pairs[name]) {
    const top = sideBySide(on, sc, refs, pairs[name]);
    placeSignedIn({ get, on, id, made: signedIn[name] ?? [], top, x: [430, 2175] });
    continue;
  }
  if (name === "Sidebar") { sidebarPage(on, sc, refs[0]); continue; }
  if (name === "Navbar") { navbarPage(on, sc, refs[0]); continue; }
  if (name === "Header") { headerPage(on, refs[0]); continue; }
  const boxes = get(on, refs.map(id));
  let x = 0;
  exec(FILE, [on, ...boxes.map((b) => { const c = { command: "node.set", params: { ids: [b.id], x, y: 0 } }; x += b.width + 80; return c; })]);
}

layoutComponents({ FILE, exec, get, on: onPage("Components"), id, captions, C, columns });
// the canvas follows the Theme switch too, or the labels sitting on it vanish in dark
const sheets = pages();
exec(FILE, (sheets.pages ?? sheets).filter((p) => !p.name.startsWith("-")).map((p) => ({ command: "page.setBackground", params: { id: p.id, color: { $var: "canvas/page" } } })));
write(FILE);
/** The file as it is on the disk, read as JSON. */
function asJson(first = () => {}) {
  const json = out("layout.json");
  execFileSync("figcraft-cli", ["convert", FILE, json]);
  first(json);
  const file = JSON.parse(readFileSync(json, "utf8"));
  rmSync(json);
  return file;
}
const used = usage(asJson((json) => execFileSync("python3", [tool("layout-check.py"), json], { stdio: "inherit" })), boards);
fillUses({ FILE, exec, id, on: onPage("Index"), used });
exec(FILE, withPages(used).map(({ layer, description }) => ({ command: "node.set", params: { ids: [id(layer)], description } })));
orderPages({ FILE, exec, pages, boards });
linkIndex({ FILE, exec, id, home: sectionPages({ FILE, exec, pages, boards }) });
exec(FILE, [onPage("Start here")]);
writeIndex({ FILE, exec, out, boards, used });
exec(FILE, [{ command: "file.rename", params: { name: "foliodash" } }]); // else the app shows the name it was built under
write(FILE);
const seen = looks(asJson());
keepHandEdits(FINAL);
renameSync(FILE, FINAL);
stamp(FINAL);

const pictures = [["Start here", "start"], ["Index", "index"], ["Guides", "guides"], ["Foundations", "foundations"], ["Icons", "icons"], ["Components", "components"], ["States", "states"], ["Portfolio", "portfolio"], ["Sidebar", "sidebar"], ["Navbar", "navbar"], ["Header", "header"], ["Expenses", "expenses"], ["Activity", "activity"], ["Import", "import"], ["Import history", "import-history"], ["Checkpoints", "checkpoints"], ["Fund", "fund"], ["Reports", "reports"], ["Report", "report"], ["Your data", "your-data"], ...boards.map((b) => [b.name, b.name.toLowerCase().replaceAll(" ", "-")])];
await takePictures({ from: FINAL, wanted: pictures, seen, fresh: FRESH });
console.log("built", FINAL);
