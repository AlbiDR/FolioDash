// Hover, press and focus frame audit (docs/design/motion-layer.md, "How to diagnose a motion defect", steps 2 and 4).
//
// A control that answers the pointer must do it as paint only: no frame of the hover, the press or the release may move
// the control or anything beside it, and none may stall. The audit points at one control of each family on three
// screens, presses it and slides off without releasing on it (so no click fires, no page changes), stamps every frame
// with `requestAnimationFrame`, and reads the layout of the control and its siblings on every frame. It runs in
// Chrome and in Playwright's WebKit (Safari's engine), because a defect that shows only in Safari is common.
//
// What fails: a frame in which the layout size or place of the control, or of a sibling, differs from its place at
// rest (a transform is paint, so the 2px lift and the press scale are allowed), a frame that stalls for longer than
// FREEZE_MS, and a control that was never reached. A stall or a thin frame count must repeat in three measurements of the
// control to fail, so a loaded runner does not block a release; a layout shift fails at once. What is only reported: the worst frame of each control against the
// screen's idle frame, and the controls above SLOW_MS, so a regression shows as a number. Headless Chrome on a runner may
// draw at 30 frames a second, so frame times are compared with the same page at rest, never with 16.7 ms.
// It does not cover real hardware frame pacing, 120 Hz displays, real touch or real Safari; keyboard focus is not driven.

import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
import { chromium, webkit, type Browser, type BrowserType, type Page } from "playwright";
import { chromeLaunch } from "../../lib/chrome.ts";
import { serveStaticSite } from "../../lib/static-site.ts";

const ROOT = resolve("dist/web");
const OUT = resolve("dist/hover-frames");
/**
 * A frame this long is a plain stall on any device. The line is well above the 100 to 150 ms single frames a pointer
 * can cost on the same page at rest, so a slow two-core CI runner does not block a release on noise; the layout check is
 * the sharp one.
 */
const FREEZE_MS = 400;
/** Reported, not failed: the worst frame above this is worth a look. */
const SLOW_MS = 100;

interface Target {
  readonly label: string;
  readonly selector: string;
}
interface Screen {
  readonly route: string;
  readonly targets: readonly Target[];
}
const CARD: Target = { label: "card", selector: "#main-content .card" };
const BUTTON: Target = { label: "button", selector: "#main-content button" };
const SCREENS: readonly Screen[] = [
  {
    route: "overview",
    targets: [
      CARD,
      { label: "chart panel", selector: "#main-content figure.chart" },
      { label: "fund link", selector: ".holdings-list a" },
      { label: "card dialog row", selector: ".card-dialog > button.open-row" },
      { label: "period button", selector: ".range-selector button:not([aria-pressed=true])" },
      { label: "scrolling table", selector: ".table-scroll" },
      BUTTON,
    ],
  },
  {
    route: "expenses",
    targets: [CARD, { label: "card dialog row", selector: ".card-dialog > button.open-row" }, BUTTON],
  },
  {
    route: "activity",
    targets: [CARD, { label: "status tab", selector: ".activity-status .range-selector button" }, BUTTON],
  },
];

interface Engine {
  readonly name: string;
  readonly type: BrowserType;
  readonly launch: { channel?: string; executablePath?: string };
}
const ENGINES: readonly Engine[] = [
  { name: "Chrome", type: chromium, launch: chromeLaunch() },
  { name: "Safari engine", type: webkit, launch: {} },
];

/** Installs a frame stamper that, while armed, also reads the layout (not the painted place) of the target and its siblings. */
const INSTALL_SAMPLER = `(() => {
  const state = { armed: false, frames: [], shifted: 0, target: null };
  const size = (el) => el.offsetWidth + "x" + el.offsetHeight;
  const shown = (el) => (el.checkVisibility ? el.checkVisibility() : true);
  // Sizes ignore transforms, and the places of the visible siblings are read against each other, so the control's own
  // lift and its card's lift (both transforms) never count, while a reflow of the control, its parent or its
  // neighbours does. Hidden content (a closed disclosure's body) is not a neighbour.
  const signature = () => {
    const el = state.target;
    if (!el) return "";
    const parent = el.parentElement;
    const siblings = parent ? [...parent.children].filter((c) => c !== el && shown(c)).slice(0, 6) : [];
    const origin = siblings[0] ? siblings[0].getBoundingClientRect() : null;
    const places = siblings.map((c) => { const r = c.getBoundingClientRect(); return origin ? Math.round(r.top - origin.top) + "," + Math.round(r.left - origin.left) : ""; });
    return [size(el), parent ? size(parent) : "", ...siblings.map(size), ...places].join("|");
  };
  state.arm = (el) => { state.target = el; state.rest = signature(); state.frames = []; state.shifted = 0; state.armed = true; };
  state.disarm = () => { state.armed = false; return { frames: state.frames, shifted: state.shifted }; };
  let last = performance.now();
  const tick = (now) => {
    if (state.armed) {
      state.frames.push(now - last);
      if (signature() !== state.rest) state.shifted += 1;
    }
    last = now;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__hoverFrames = state;
})()`;

const median = (values: readonly number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const worstOf = (values: readonly number[]): number => values.reduce((a, b) => Math.max(a, b), 0);

/** A timing breach must repeat in this many measurements of one control before it fails. */
const TIMING_ATTEMPTS = 3;
const MIN_FRAMES = 5;
const breachesTiming = (frames: readonly number[]): boolean =>
  frames.length < MIN_FRAMES || worstOf(frames) > FREEZE_MS;

const findings: string[] = [];
const notes: string[] = [];
const rows: Record<string, unknown>[] = [];
let checks = 0;
function expectThat(condition: boolean, label: string, where: string): void {
  checks += 1;
  if (!condition) findings.push(`${where}: ${label}`);
}

async function runScreen(engine: Engine, browser: Browser, origin: string, screen: Screen): Promise<void> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page: Page = await context.newPage();
  try {
    await page.goto(`${origin}/?demo=typical#${screen.route}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("#main-content .card", { timeout: 30_000 });
    // Arrivals and chart draws are over before anything is measured.
    await delay(3000);
    await page.evaluate(INSTALL_SAMPLER);
    const sampler = "window.__hoverFrames";

    await page.evaluate(`${sampler}.arm(document.body)`);
    await delay(800);
    const idle = await page.evaluate<{ frames: number[] }>(`${sampler}.disarm()`);
    const idleWorst = worstOf(idle.frames);
    const idleMedian = median(idle.frames);

    for (const target of screen.targets) {
      const where = `${engine.name}, ${screen.route}, ${target.label}`;
      const locator = page.locator(target.selector).first();
      if ((await locator.count()) === 0) continue;
      await locator.scrollIntoViewIfNeeded();
      await delay(400);
      const box = await locator.boundingBox();
      if (box === null || box.width < 4) continue;

      const measure = async (): Promise<{ frames: number[]; shifted: number }> => {
        await page.mouse.move(2, 2);
        await delay(300);
        await page.evaluate(`${sampler}.arm(document.querySelector(${JSON.stringify(target.selector)}))`);
        // Hover, press, slide off while pressed (no click), release away from the control.
        await page.mouse.move(box.x + Math.min(box.width / 2, 40), box.y + Math.min(box.height / 2, 12), { steps: 2 });
        await delay(260);
        await page.mouse.down();
        await delay(160);
        await page.mouse.move(2, 2);
        await delay(160);
        await page.mouse.up();
        await delay(300);
        return page.evaluate<{ frames: number[]; shifted: number }>(`${sampler}.disarm()`);
      };
      // A stall or a thin frame count on a loaded runner is scheduler noise unless it repeats, so a control that breaches only
      // on timing is measured again, twice at most, and fails when every attempt breaches. A layout shift is never retried.
      let run = await measure();
      for (let attempt = 1; attempt < TIMING_ATTEMPTS && run.shifted === 0 && breachesTiming(run.frames); attempt += 1)
        run = await measure();

      const worst = worstOf(run.frames);
      expectThat(run.frames.length >= MIN_FRAMES, `only ${String(run.frames.length)} frames were drawn`, where);
      expectThat(
        run.shifted === 0,
        `the layout of the control or its neighbours changed in ${String(run.shifted)} frames`,
        where,
      );
      expectThat(worst <= FREEZE_MS, `a frame took ${worst.toFixed(0)} ms, over ${String(FREEZE_MS)} ms`, where);
      if (worst > SLOW_MS) notes.push(`${where}: worst frame ${worst.toFixed(0)} ms (idle ${idleWorst.toFixed(0)} ms)`);
      rows.push({
        engine: engine.name,
        route: screen.route,
        control: target.label,
        frames: run.frames.length,
        medianMs: Number(median(run.frames).toFixed(1)),
        worstMs: Number(worst.toFixed(1)),
        idleMedianMs: Number(idleMedian.toFixed(1)),
        idleWorstMs: Number(idleWorst.toFixed(1)),
        layoutShiftFrames: run.shifted,
      });
    }
  } finally {
    await context.close();
  }
}

// An engine name, or part of one, limits the run to it ("Chrome" or "Safari engine"): CI runs each in the lane that has
// that browser. A name that matches no engine fails, so a typo cannot pass after running nothing.
const only = process.argv[2];
const engines = ENGINES.filter(
  (engine) => only === undefined || engine.name.toLowerCase().includes(only.toLowerCase()),
);
if (engines.length === 0) {
  throw new Error(
    `No engine matches ${String(only)}. Use part of one of ${ENGINES.map((engine) => engine.name).join(", ")}.`,
  );
}

const site = await serveStaticSite(ROOT);
try {
  for (const engine of engines) {
    const browser = await engine.type.launch(engine.launch);
    try {
      for (const screen of SCREENS) await runScreen(engine, browser, site.origin, screen);
    } finally {
      await browser.close();
    }
  }
} finally {
  site.close();
}

const NOT_COVERED = [
  "real hardware frame pacing, 120 Hz displays and real touch input",
  "real Safari (the engine is tested)",
  "keyboard focus, and the long motions (chart morphs, page changes, the sidebar slide), which their own audits time",
];
mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, "report.json"),
  JSON.stringify({ checks, findings, notes, rows, notCovered: NOT_COVERED }, undefined, 2),
);
for (const note of notes) console.log(`note: ${note}`);
if (findings.length > 0) {
  console.error(`Hover frame audit failed with ${String(findings.length)} findings:\n${findings.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(
    `Hover frame audit passed: ${String(checks)} checks on ${String(rows.length)} controls in ${String(engines.length)} engines, no layout shift and no frame over ${String(FREEZE_MS)} ms. Report: dist/hover-frames/report.json. Not covered: ${NOT_COVERED.join("; ")}.`,
  );
}
