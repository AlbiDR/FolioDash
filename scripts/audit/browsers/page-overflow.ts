// Page overflow audit: the page itself never scrolls sideways, and a wide table scrolls inside its own region. It runs
// the production build in Playwright's Chromium (Google Chrome), Firefox and WebKit, in dark and light, at eight widths
// from the 320px reflow width to a large desktop, on the screens that hold wide tables (Month by month, Portfolio, a
// Fund) and on Your data. It uses the synthetic demo only and blocks every network request that is not the local server.
//
// Three assertions per screen, width and scheme:
//   1. the document is no wider than the window (scrollWidth <= clientWidth);
//   2. every table wider than the box around it sits inside a region that scrolls sideways on its own;
//   3. no box reaches past the right edge of the window unless an ancestor clips or scrolls it. That covers sticky
//      cells, the edge drawn beside a pinned column, negative margins and anything sized in viewport units.
// A separate scan fails if a stylesheet sizes anything in viewport width units (`100vw` and its siblings), which is the
// usual way a page grows by the width of a scrollbar.

import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
import { type BrowserType, type Page, chromium, firefox, webkit } from "playwright";
import {
  CONTROLS,
  FOCUS,
  FRAMES,
  MEASURE,
  MOTION,
  WIDEST,
  selectorScript,
  type ControlReport,
  type FocusReport,
  type Measurement,
  type SelectorReport,
} from "./page-overflow-probes.ts";

const ROOT = resolve("dist/web");
const SOURCE = resolve("src");
const WIDTHS = [320, 340, 352, 360, 375, 416, 432, 433, 768, 1023, 1024, 1280, 1440, 1920] as const;
// Every screen is measured at these. The widths between them (340 and 352) matter only to the period selector.
const FULL_WIDTHS: readonly number[] = [320, 360, 375, 768, 1024, 1280, 1440, 1920];
const SELECTOR_WIDTHS: readonly number[] = [320, 340, 352, 360, 375, 416, 432, 433, 1023, 1024, 1440];
// The period selector sits on Portfolio and Fund; the Activity status filter is the same control.
const SELECTORS: readonly {
  readonly route: string;
  readonly selector: string;
  readonly widths?: readonly number[];
}[] = [
  { route: "overview", selector: ".chart-controls .range-selector" },
  { route: "fund/XSDEMOEQ0008", selector: ".chart-controls .range-selector" },
  // Activity's status filter does not reflow at narrow widths, so one narrow width and the tier's edges are enough.
  {
    route: "activity",
    selector: ".activity-status .range-selector",
    widths: [320, 1023, 1024, 1440],
  },
] as const;
// The compact desktop control tier starts at 64rem (1024px). 1023px is the last width without it. Every screen is checked.
const CONTROL_WIDTHS: readonly number[] = [1023, 1024, 1440];
const CONTROL_ROUTES = [
  "overview",
  "expenses",
  "activity",
  "import",
  "history",
  "connection",
  "months",
  "fund/XSDEMOEQ0008",
] as const;
const SCHEMES = ["dark", "light"] as const;
const ROUTES = ["months", "overview", "fund/XSDEMOEQ0008", "connection"] as const;
const TYPES: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".txt": "text/plain",
};
const chrome = process.env["CHROME_PATH"] === undefined ? { channel: "chrome" } : {};
const ENGINES: readonly {
  readonly name: string;
  readonly type: BrowserType;
  readonly launch: { channel?: string };
}[] = [
  { name: "Chrome", type: chromium, launch: chrome },
  { name: "Firefox", type: firefox, launch: {} },
  { name: "Safari engine", type: webkit, launch: {} },
];

const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url ?? "/", "http://x").pathname)).replace(
    /^(\.\.[/\\])+/u,
    "",
  );
  let file = join(ROOT, path);
  if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) file = join(ROOT, "index.html");
  response.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
  createReadStream(file).pipe(response);
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const address = server.address();
const origin = `http://127.0.0.1:${String(typeof address === "object" && address !== null ? address.port : 0)}`;

const findings: string[] = [];
let checks = 0;
function expectThat(condition: boolean, label: string, where: string): void {
  checks += 1;
  if (!condition) findings.push(`${where}: ${label}`);
}

async function checkSelector(page: Page, route: string, selector: string, where: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target;
  }, route);
  await delay(900);
  const buttons = page.locator(`${selector} button`);
  const count = await buttons.count();
  for (const index of [0, count - 1]) {
    await buttons.nth(index).click();
    // A pointer resting on a button lifts it a little, which is not misalignment: move it away before measuring.
    await page.mouse.move(1, 1);
    await delay(700);
    // On a loaded runner the pill can still be sliding after the fixed wait, so it is measured where it rests.
    const here = `${where}, ${route}, option ${String(index + 1)}`;
    await settleMotion(page, here);
    const report = await page.evaluate<SelectorReport | null>(selectorScript(selector));
    if (report === null) {
      expectThat(false, "no period selector on the screen", here);
      continue;
    }
    const compact = report.width >= 1024;
    const floor = report.width < 368 ? 40 : 48;
    const starved = report.chosen === index ? "" : `; ${String(count)} buttons counted${await framesDrawn(page)}`;
    expectThat(report.chosen === index, `option ${String(index + 1)} is not the chosen one${starved}`, here);
    expectThat(
      report.smallest >= floor - 0.5,
      `a period button is ${report.smallest.toFixed(1)}px wide, under ${String(floor)}px`,
      here,
    );
    expectThat(report.drift <= 0.5, `the selection pill is ${report.drift.toFixed(2)}px off the chosen button`, here);
    expectThat(
      report.pillWidthDrift <= 0.5,
      `the selection pill is ${report.pillWidthDrift.toFixed(2)}px wider or narrower than its button`,
      here,
    );
    expectThat(
      report.topDrift <= 0.5,
      `the selection pill is ${report.topDrift.toFixed(2)}px off the button's top`,
      here,
    );
    expectThat(
      report.pillHeightDrift <= 0.5,
      `the selection pill is ${report.pillHeightDrift.toFixed(2)}px taller or shorter than its button`,
      here,
    );
    // The compact tier: a 36px group of 30px pills from 1024px, the 48px pills below it.
    expectThat(
      compact ? report.group <= 36.5 && report.height <= 30.5 : report.height >= 47.5,
      `the group is ${report.group.toFixed(1)}px and its pills ${report.height.toFixed(1)}px at ${String(report.width)}px`,
      here,
    );
    expectThat(report.pastCard <= 0.5, `the selector reaches ${report.pastCard.toFixed(1)}px past its card`, here);
  }
  // Keyboard focus: an arrow key moves it to the next pill, and its ring must be drawn and not cut off.
  await buttons.nth(0).click();
  await page.keyboard.press("ArrowRight");
  await delay(300);
  const focus = await page.evaluate<FocusReport | null>(FOCUS);
  const here = `${where}, ${route}, keyboard focus`;
  expectThat(focus !== null && focus.drawn, "the focused period pill shows no focus ring", here);
  expectThat(focus !== null && !focus.cut, "the focus ring of a period pill is cut off by its container", here);
  await buttons.nth(0).click();
}

/**
 * Waits until nothing finite is still moving, so a box is measured where it rests and not part way through its arrival.
 * An animation on an element that is not rendered, such as the content of a closed disclosure, cannot move a visible
 * box; Firefox leaves it pending until the element is shown, so it is not counted.
 */
async function settleMotion(page: Page, where: string): Promise<void> {
  const settled = await page.evaluate<boolean>(`new Promise((resolve) => {
    const deadline = performance.now() + 4000;
    const check = () => {
      const moving = document.getAnimations().filter((animation) => animation.playState === "running" && animation.effect !== null && animation.effect.getComputedTiming().iterations !== Infinity && !(animation.effect.target instanceof Element && !animation.effect.target.checkVisibility()));
      if (moving.length === 0) resolve(true);
      else if (performance.now() > deadline) resolve(false);
      else setTimeout(check, 60);
    };
    check();
  })`);
  // A page still moving after four seconds would be measured part way through an arrival, so it is a finding itself.
  expectThat(
    settled,
    "finite motion was still running four seconds later, so the boxes could not be measured at rest",
    where,
  );
  await delay(100);
}

async function checkControls(page: Page, route: string, where: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target;
  }, route);
  await delay(900);
  await page.mouse.move(1, 1);
  const here = `${where}, ${route}`;
  await settleMotion(page, here);
  const report = await page.evaluate<ControlReport>(CONTROLS);
  if (report.width < 1024) {
    expectThat(report.compact === 0, `${String(report.compact)} controls carry a compact hit box below 1024px`, here);
    return;
  }
  expectThat(report.small.length === 0, `hit boxes under 48px: ${report.small.join("; ")}`, here);
  expectThat(report.tall.length === 0, `compact controls taller than 40px: ${report.tall.join("; ")}`, here);
  expectThat(report.offCentre.length === 0, `hit boxes off centre: ${report.offCentre.join("; ")}`, here);
  expectThat(
    report.overlaps.length === 0,
    `hit boxes that overlap another control: ${[...new Set(report.overlaps)].slice(0, 6).join("; ")}`,
    here,
  );
  expectThat(report.rows.length === 0, `compact controls off the centre of their row: ${report.rows.join("; ")}`, here);
  expectThat(
    report.clipped.length === 0,
    `hit boxes cut off by their container or the window: ${report.clipped.join("; ")}`,
    here,
  );
}

async function measure(page: Page, route: string, where: string): Promise<void> {
  await page.evaluate((target) => {
    location.hash = target;
  }, route);
  await delay(900);
  // Disclosures hold wide tables too (the chart values), so they are opened for the measurement.
  await page.evaluate("document.querySelectorAll('details').forEach((details) => { details.open = true; })");
  await delay(300);
  const found = await page.evaluate<Measurement>(MEASURE);
  const here = `${where}, ${route}`;
  // Read only when a check below fails, at once, so the message says what was moving at the moment of the measurement.
  const moving = await motionIfFailed(page, found);
  expectThat(
    found.scrollWidth <= found.width,
    `the page is ${String(found.scrollWidth)}px wide in a ${String(found.width)}px window${moving}`,
    here,
  );
  expectThat(
    found.uncontained.length === 0,
    `tables not inside a sideways scroller: ${found.uncontained.join("; ")}${moving}`,
    here,
  );
  expectThat(found.past.length === 0, `boxes past the right edge: ${found.past.join("; ")}${moving}`, here);
  if (route !== "months") return;
  // A statement dated off the usual mid-month day gets its date as visually hidden text in its column header
  // (features/overview/months-parts.tsx). That text is absolutely positioned, so unless the scroller around the table is
  // its containing block it escapes the scroller and widens the page by the width of the table (reported on 2026-11-28 for a
  // history of 86 statements). The synthetic demo has none, so the same markup is added to every statement column.
  await page.evaluate(`for (const th of document.querySelectorAll('.matrix thead th:nth-child(n + 3)')) {
    const note = document.createElement('span');
    note.className = 'visually-hidden';
    note.textContent = ', statement dated 1 September';
    th.append(note);
  }`);
  await delay(200);
  const irregular = await page.evaluate<Measurement>(MEASURE);
  const movingThen = await motionIfFailed(page, irregular);
  expectThat(
    irregular.scrollWidth <= irregular.width,
    `with hidden date text in every statement column the page is ${String(irregular.scrollWidth)}px wide in a ${String(irregular.width)}px window${movingThen}`,
    here,
  );
}

/**
 * What was moving and what forces the width when a measurement fails, for its message; nothing when every check of
 * `found` passes.
 */
async function motionIfFailed(page: Page, found: Measurement): Promise<string> {
  if (found.scrollWidth <= found.width && found.uncontained.length === 0 && found.past.length === 0) return "";
  const running = await page.evaluate<string[]>(MOTION);
  const widest = await page.evaluate<{ chains: string[]; state: string }>(WIDEST);
  return `; running animations: ${running.length === 0 ? "none" : running.join(" | ")}; widest: ${widest.chains.join(" || ")}; ${widest.state}${await framesDrawn(page)}`;
}

/** How many frames the page draws in half a second, for a failed check's message. */
async function framesDrawn(page: Page): Promise<string> {
  return `; frames in 500ms: ${String(await page.evaluate<number>(FRAMES))}`;
}

/** One independent kind of check. Each task owns a fresh context, so tasks share nothing and can run side by side. */
type Kind = "measure" | "selectors" | "controls";
// The selectors and the controls look the same in both schemes, so they are checked once, in dark. Only the overflow
// measurement runs in both. Dark carries three times the work of light, so splitting by kind, not by scheme, keeps the
// longest task short.
const TASKS: readonly {
  readonly scheme: (typeof SCHEMES)[number];
  readonly kind: Kind;
}[] = [
  { scheme: "dark", kind: "measure" },
  { scheme: "light", kind: "measure" },
  { scheme: "dark", kind: "selectors" },
  { scheme: "dark", kind: "controls" },
];

async function runTask(
  browser: Awaited<ReturnType<BrowserType["launch"]>>,
  engine: string,
  scheme: (typeof SCHEMES)[number],
  kind: Kind,
): Promise<void> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: scheme,
    serviceWorkers: "block",
  });
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/#overview`);
  await delay(1200);
  // The first-run notice shifts every page by the same amount and says nothing about overflow, so it is dismissed.
  await page.evaluate(
    "[...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Dismiss')?.click()",
  );
  for (const width of WIDTHS) {
    const here = `${engine}, ${scheme}, ${String(width)}px`;
    const wanted =
      kind === "measure"
        ? FULL_WIDTHS.includes(width)
        : kind === "selectors"
          ? SELECTOR_WIDTHS.includes(width)
          : CONTROL_WIDTHS.includes(width);
    if (!wanted) continue;
    await page.setViewportSize({ width, height: 900 });
    await delay(300);
    if (kind === "measure") for (const route of ROUTES) await measure(page, route, here);
    if (kind === "selectors")
      for (const target of SELECTORS)
        if (target.widths === undefined || target.widths.includes(width))
          await checkSelector(page, target.route, target.selector, here);
    if (kind === "controls") for (const route of CONTROL_ROUTES) await checkControls(page, route, here);
  }
  await context.close();
}

// `npm run audit:page-overflow -- Firefox` runs one engine, which is how CI gives each engine its own machine.
const only = process.argv[2];
const selected = ENGINES.filter((engine) => only === undefined || engine.name === only);
if (selected.length === 0)
  throw new Error(`Unknown engine: ${String(only)}. Use one of ${ENGINES.map((engine) => engine.name).join(", ")}.`);

try {
  // The engines and the tasks inside each are independent, so they all run side by side: one after another the audit
  // outlasts its CI step.
  await Promise.all(
    selected.map(async (engine) => {
      const browser = await engine.type.launch({
        headless: true,
        ...engine.launch,
      });
      try {
        await Promise.all(
          TASKS.map(async (task) => {
            const started = performance.now();
            await runTask(browser, engine.name, task.scheme, task.kind);
            // Printed so a CI log shows which task sets the audit's length.
            console.log(
              `${engine.name}, ${task.scheme} ${task.kind}: ${((performance.now() - started) / 1000).toFixed(0)} s`,
            );
          }),
        );
      } finally {
        await browser.close();
      }
    }),
  );
} finally {
  server.close();
}

// The stylesheets never size anything in viewport width units: a page sized to 100vw is as wide as the window plus a
// scrollbar, and scrolls sideways on every engine that draws one.
function stylesheets(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return stylesheets(path);
    return entry.name.endsWith(".css") ? [path] : [];
  });
}
for (const sheet of stylesheets(SOURCE)) {
  const text = readFileSync(sheet, "utf8").replace(/\/\*[\s\S]*?\*\//gu, "");
  expectThat(
    !/(?<![\d.])100[dsl]?vw\b/u.test(text),
    "a stylesheet sizes something at 100vw",
    sheet.replace(`${SOURCE}/`, "src/"),
  );
}

if (findings.length > 0) {
  console.error(
    `Page overflow audit failed: ${String(findings.length)} of ${String(checks)} checks.\n${findings.slice(0, 40).join("\n")}`,
  );
  process.exit(1);
}
console.log(
  `Page overflow audit passed: ${String(checks)} checks across ${String(selected.length)} engines, ${String(SCHEMES.length)} schemes, ${String(WIDTHS.length)} widths and ${String(ROUTES.length)} screens; no page scrolls sideways and every wide table scrolls inside its own region.`,
);
