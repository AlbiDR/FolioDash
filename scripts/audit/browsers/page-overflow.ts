// Page overflow audit: the page itself never scrolls sideways, and a wide table scrolls inside its own region. It runs
// the production build in Playwright's Chromium (Google Chrome), Firefox and WebKit, in dark and light, at eight widths
// from the 320px reflow width to a large desktop, on the screens that hold wide tables or lists (Reports, a report,
// Portfolio, a Fund) and on Your data. It uses the synthetic demo only and blocks every network request that is not the local server.
//
// Three assertions per screen, width and scheme:
//   1. the document is no wider than the window (scrollWidth <= clientWidth);
//   2. every table wider than the box around it sits inside a region that scrolls sideways on its own;
//   3. no box reaches past the right edge of the window unless an ancestor clips or scrolls it. That covers sticky
//      cells, the edge drawn beside a pinned column, negative margins and anything sized in viewport units.
// A separate scan fails if a stylesheet sizes anything in viewport width units (`100vw` and its siblings), which is the
// usual way a page grows by the width of a scrollbar.

import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
import { chromeLaunch } from "../../lib/chrome.ts";
import { takeCores } from "../../lib/machine/cpu-budget.ts";
import { atMost } from "../../lib/run-command.ts";
import { serveStaticSite } from "../../lib/static-site.ts";
import { type BrowserType, type Page, chromium, firefox, webkit } from "playwright";
import {
  CONTROLS,
  FRAMES,
  MEASURE,
  MOTION,
  WIDEST,
  selectorScript,
  type ControlReport,
  type Measurement,
  type SelectorReport,
} from "./page-overflow-probes.ts";
import type { FocusReport } from "./focus-ring.ts";
import { MIN_RING_CONTRAST } from "../contrast/painted-colors.ts";
import { pageScript } from "../../lib/page-script.ts";
import { WAIT, untilTrue } from "../../lib/audit-timing.ts";
import { DEMO_REPORT, SCREEN_HEADINGS, screenArrived } from "../../lib/demo-page.ts";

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
  { route: "overview", selector: ".chart-controls > .range-selector" },
  { route: "fund/XSDEMOEQ0008", selector: ".chart-controls > .range-selector" },
  // Activity's view switch does not reflow at narrow widths, so one narrow width and the tier's edges are enough.
  {
    route: "activity",
    selector: ".activity-show .range-selector",
    widths: [320, 1023, 1024, 1440],
  },
  // The gain shown in Reports. A wider page shows every gain and has no switch.
  {
    route: "reports",
    selector: ".reports-figure .range-selector",
    widths: [320, 375, 1023, 1024],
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
  "reports",
  DEMO_REPORT,
  "fund/XSDEMOEQ0008",
] as const;
const SCHEMES = ["dark", "light"] as const;
const ROUTES = ["reports", DEMO_REPORT, "overview", "fund/XSDEMOEQ0008", "connection"] as const;
const chrome = chromeLaunch();
const ENGINES: readonly {
  readonly name: string;
  readonly type: BrowserType;
  readonly launch: { channel?: string; executablePath?: string };
}[] = [
  { name: "Chrome", type: chromium, launch: chrome },
  { name: "Firefox", type: firefox, launch: {} },
  { name: "Safari engine", type: webkit, launch: {} },
];

const focusScript = await pageScript(new URL("./focus-ring.ts", import.meta.url), "__focusRing");

/** Undefined in CI, where the engine has a machine to itself and every task runs at once. */
const cores = await takeCores({ most: 4, least: 3 });
const site = await serveStaticSite(ROOT);
const { origin } = site;

const findings: string[] = [];
let checks = 0;
function expectThat(condition: boolean, label: string, where: string): void {
  checks += 1;
  if (!condition) findings.push(`${where}: ${label}`);
}

/**
 * Opens a screen and waits until it is on the page, then for its arrival. A screen's code loads on demand, and on a loaded
 * runner that outlasted the fixed wait: Activity's filter was counted before it existed (beta run 49648246546), and a
 * screen that is not there yet passes every overflow check without being measured.
 */
async function openScreen(page: Page, route: string, where: string): Promise<void> {
  // The width is read on every frame from the change on: a part that only crosses past the edge is gone at rest.
  await page.evaluate(`(() => {
    window.__widest = 0;
    const until = performance.now() + ${String(WAIT.arrival)};
    const look = () => {
      const root = document.documentElement;
      window.__widest = Math.max(window.__widest, root.scrollWidth - root.clientWidth);
      if (performance.now() < until) requestAnimationFrame(look);
    };
    location.hash = ${JSON.stringify(route)};
    requestAnimationFrame(look);
  })()`);
  const url = await page.evaluate("location.href");
  const missing = await untilTrue(page, screenArrived(String(url), SCREEN_HEADINGS[route] ?? null)).then(
    () => null,
    (error: unknown) => String(error),
  );
  expectThat(missing === null, `the screen did not arrive: ${missing ?? ""}`, `${where}, ${route}`);
  await delay(WAIT.arrival);
  const widest = await page.evaluate<number>("window.__widest");
  expectThat(widest <= 0, `the page was ${String(widest)}px too wide while the screen arrived`, `${where}, ${route}`);
}

async function checkSelector(page: Page, route: string, selector: string, where: string): Promise<void> {
  await openScreen(page, route, where);
  const groups = await page.locator(selector).count();
  expectThat(groups > 0, "no period selector on the screen", `${where}, ${route}`);
  for (let group = 0; group < groups; group++) await checkGroup(page, route, selector, group, where);
}

async function checkGroup(page: Page, route: string, selector: string, group: number, where: string): Promise<void> {
  const buttons = page.locator(selector).nth(group).locator("button");
  const count = await buttons.count();
  for (const index of [0, count - 1]) {
    await buttons.nth(index).click();
    // A pointer resting on a button lifts it a little, which is not misalignment: move it away before measuring.
    await page.mouse.move(1, 1);
    await delay(WAIT.pillRest);
    // On a loaded runner the pill can still be sliding after the fixed wait, so it is measured where it rests.
    const here = `${where}, ${route}${group === 0 ? "" : `, selector ${String(group + 1)}`}, option ${String(index + 1)}`;
    await settleMotion(page, here);
    const report = await page.evaluate<SelectorReport | null>(selectorScript(selector, group));
    if (report === null) {
      expectThat(false, "no period selector on the screen", here);
      continue;
    }
    // On a phone a chart's periods share the card's width, down to a 24px floor (WCAG 2.5.8; docs/operations/web-quality.md);
    // the three words of Activity's status always have 48px.
    const period = selector.includes(".chart-controls");
    const floor = period && report.width < 640 ? 24 : 48;
    const starved = report.chosen === index ? "" : `; ${String(count)} buttons counted${await framesDrawn(page)}`;
    expectThat(report.chosen === index, `option ${String(index + 1)} is not the chosen one${starved}`, here);
    expectThat(
      report.smallest >= floor - 0.5,
      `a period button is ${report.smallest.toFixed(1)}px wide, under ${String(floor)}px`,
      here,
    );
    expectThat(report.drift <= 0.5, `the thumb is ${report.drift.toFixed(2)}px off the chosen option`, here);
    expectThat(report.height >= 47.5, `an option's hit box is ${report.height.toFixed(1)}px high, under 48px`, here);
    // A period's track is 44px; a status track is as high as the fields it stands with, beside them or under them.
    const height = period ? 44 : 48;
    expectThat(
      Math.abs(report.group - height) <= 0.5,
      `the track is ${report.group.toFixed(1)}px high at ${String(report.width)}px, not ${String(height)}px`,
      here,
    );
    expectThat(report.pastCard <= 0.5, `the selector reaches ${report.pastCard.toFixed(1)}px past its card`, here);
  }
  // Keyboard focus: an arrow key moves it to the next tab, and its ring must be drawn and not cut off. The tab the
  // last click left chosen, with the pointer away from it, shows what a chosen tab draws without a ring.
  await page.evaluate(focusScript);
  const chosen = `document.querySelectorAll(${JSON.stringify(selector)})[${String(group)}].querySelector("button[aria-pressed=true]")`;
  const atRest = await page.evaluate<string[]>(`__focusRing.edgesAtRest(${chosen})`);
  await buttons.nth(0).click();
  await page.keyboard.press("ArrowRight");
  await delay(WAIT.move);
  const here = `${where}, ${route}, keyboard focus`;
  // The ring arrives on a transition, and halfway through it its color is still faint.
  await settleMotion(page, here);
  const focus = await page.evaluate<FocusReport | null>(`__focusRing.focusRing(${JSON.stringify(atRest)})`);
  expectThat(
    focus !== null && focus.contrast >= MIN_RING_CONTRAST,
    `the focused period tab shows no focus ring (contrast ${(focus?.contrast ?? 0).toFixed(2)}, ${String(MIN_RING_CONTRAST)} needed)`,
    here,
  );
  expectThat(focus !== null && !focus.cut, "the focus ring of a period tab is cut off by its container", here);
  await buttons.nth(0).click();
}

/**
 * Waits until nothing time-driven and finite is still moving, so a box is measured where it rests. Scroll is held still.
 * An animation on an element that is not rendered, such as the content of a closed disclosure, cannot move a visible
 * box; Firefox leaves it pending until the element is shown, so it is not counted.
 * Safari's engine calls a motion finished by the clock while the page still shows an earlier moment of it, and a loaded
 * runner can go without a frame for longer than the wait below: a thumb was read 28px short of the option it then lay on
 * (beta run 52044850839). So the page must also have drawn since, and nothing may have begun with that frame.
 */
async function settleMotion(page: Page, where: string): Promise<void> {
  const settled = await page.evaluate<boolean>(`new Promise((resolve) => {
    const deadline = performance.now() + ${String(WAIT.slowStart)};
    let drawn = false;
    const check = () => {
      const moving = document.getAnimations().filter((animation) => animation.timeline instanceof DocumentTimeline && animation.playState === "running" && animation.effect !== null && animation.effect.getComputedTiming().iterations !== Infinity && !(animation.effect.target instanceof Element && !animation.effect.target.checkVisibility()));
      if (moving.length === 0 && drawn) resolve(true);
      else if (performance.now() > deadline) resolve(false);
      else if (moving.length === 0) requestAnimationFrame(() => {
        drawn = true;
        check();
      });
      else {
        drawn = false;
        setTimeout(check, 60);
      }
    };
    check();
  })`);
  // A page still moving after that long would be measured part way through an arrival, so it is a finding itself.
  expectThat(
    settled,
    `finite motion was still running ${String(WAIT.slowStart / 1000)} seconds later, so the boxes could not be measured at rest`,
    where,
  );
  await delay(WAIT.click);
}

async function checkControls(page: Page, route: string, where: string): Promise<void> {
  await openScreen(page, route, where);
  await page.mouse.move(1, 1);
  const here = `${where}, ${route}`;
  await settleMotion(page, here);
  const report = await page.evaluate<ControlReport>(CONTROLS);
  // Below 1024px only the section bar's chips carry a hit box, so every rule after this one checks theirs alone there.
  expectThat(
    report.width >= 1024 || report.compact === 0,
    `${String(report.compact)} controls carry a compact hit box below 1024px`,
    here,
  );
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
  await openScreen(page, route, where);
  // Disclosures hold wide tables too (the chart values), so they are opened for the measurement.
  await page.evaluate("document.querySelectorAll('details').forEach((details) => { details.open = true; })");
  await delay(WAIT.move);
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
  if (route !== "reports") return;
  // Widest of all: ordered by size every month names its year, and total gain is the longest gain.
  await page.evaluate(`(() => {
    const sort = document.querySelector('.reports-sort select');
    sort.value = 'percentage';
    sort.dispatchEvent(new Event('change', { bubbles: true }));
    document.querySelector('.reports-figure button:last-of-type').click();
  })()`);
  await delay(WAIT.arrival);
  // A name only spoken is absolutely positioned text, so unless its row or column is its containing block it escapes and
  // widens the page (reported on 2026-11-28 for a history of 86 statements). A long one is added to every part of the list.
  await page.evaluate(`for (const part of document.querySelectorAll('.report-columns > *, .report-row .list-row > *')) {
    if (part instanceof SVGElement) continue;
    const note = document.createElement('span');
    note.className = 'visually-hidden';
    note.textContent = ', statement dated 1 September';
    part.append(note);
  }`);
  await delay(WAIT.reflow);
  const widest = await page.evaluate<Measurement>(MEASURE);
  const movingThen = await motionIfFailed(page, widest);
  const ordered = `${here}, by percentage with total gain and hidden text in every part`;
  expectThat(
    widest.scrollWidth <= widest.width,
    `the page is ${String(widest.scrollWidth)}px wide in a ${String(widest.width)}px window${movingThen}`,
    ordered,
  );
  expectThat(widest.past.length === 0, `boxes past the right edge: ${widest.past.join("; ")}${movingThen}`, ordered);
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
// The audit mostly waits for a page to settle, so one machine runs every task at once and the longest task sets its
// length. Dealt in five, the selectors take less time than the overflow measurement of one scheme.
const SELECTOR_PARTS = 5;
const TASKS: readonly {
  readonly scheme: (typeof SCHEMES)[number];
  readonly kind: Kind;
  /** The selectors are the longest work, so they are dealt in parts, one selector at one width at a time. */
  readonly part?: number;
}[] = [
  { scheme: "light", kind: "measure" },
  { scheme: "dark", kind: "measure" },
  { scheme: "dark", kind: "controls" },
  ...Array.from({ length: SELECTOR_PARTS }, (_, part) => ({ scheme: "dark", kind: "selectors", part }) as const),
];

async function runTask(
  browser: Awaited<ReturnType<BrowserType["launch"]>>,
  engine: string,
  scheme: (typeof SCHEMES)[number],
  kind: Kind,
  part: number | undefined,
): Promise<void> {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    colorScheme: scheme,
    serviceWorkers: "block",
  });
  await context.route("**/*", (route) => (site.owns(route.request().url()) ? route.continue() : route.abort()));
  const page = await context.newPage();
  await page.goto(`${origin}/#overview`);
  await delay(WAIT.firstLoad);
  let dealt = 0;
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
    await delay(WAIT.move);
    if (kind === "measure") for (const route of ROUTES) await measure(page, route, here);
    if (kind === "selectors")
      for (const target of SELECTORS) {
        if (target.widths !== undefined && !target.widths.includes(width)) continue;
        if (part === undefined || dealt % SELECTOR_PARTS === part)
          await checkSelector(page, target.route, target.selector, here);
        dealt += 1;
      }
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
  // The engines and the tasks inside each are independent, so they run side by side: one after another the audit outlasts
  // its CI step.
  await Promise.all(
    selected.map(async (engine) => {
      const browser = await engine.type.launch({
        headless: true,
        ...engine.launch,
      });
      try {
        await atMost(cores ?? TASKS.length, TASKS, async (task) => {
          const started = performance.now();
          await runTask(browser, engine.name, task.scheme, task.kind, task.part);
          // Printed so a CI log shows which task sets the audit's length.
          console.log(
            `${engine.name}, ${task.scheme} ${task.kind}${task.part === undefined ? "" : ` ${String(task.part + 1)}/${String(SELECTOR_PARTS)}`}: ${((performance.now() - started) / 1000).toFixed(0)} s`,
          );
        });
      } finally {
        await browser.close();
      }
    }),
  );
} finally {
  site.close();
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
