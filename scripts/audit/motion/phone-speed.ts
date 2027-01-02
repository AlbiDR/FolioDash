// How much work a phone-size screen costs the browser: it scrolls, presses and opens Portfolio, Reports, a
// report and Activity in Chrome and in Safari's engine, in light and in dark, and compares with the numbers saved in
// config/phone-speed-baseline.json. A look that adds shadows, blur or tall gradients shows up here first.
//
//   npm run audit:phone-speed                             both engines, both themes, against the saved numbers
//   npm run audit:phone-speed -- safari dark              part of an engine's name, a theme, or both
//   npm run audit:phone-speed -- --rounds 5               more rounds (3 unless told otherwise; the first of a browser costs more)
//   npm run audit:phone-speed -- --style look.css         a stylesheet laid over the built app, to try a look first
//   npm run audit:phone-speed -- --save                   writes today's numbers instead of comparing
//
// It serves dist/web, so build first, and run it with no other Playwright browser open. It is a tool for one Mac and not
// a CI lane: the saved numbers only judge the chip and the browser versions they came from.
//
// The figure is the number of processor instructions the page and drawing processes ran (processor-work.ts), and every
// run does the same work (the same number of frames, presses and openings), so a slow frame cannot hide by drawing less.
// It is not frame pacing on a real phone, and not the work of the graphics chip itself. Late frames are printed for the
// reader and never judged, so a look that is slow only on the graphics chip passes.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { cpus, release } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
import { parseArgs } from "node:util";
import { chromium, webkit, type Browser, type BrowserContext, type Page } from "playwright";
import { WAIT, untilTrue } from "../../lib/audit-timing.ts";
import { chromeLaunch } from "../../lib/chrome.ts";
import { DEMO_REPORT, DEMO_START, SCREEN_HEADINGS, screenArrived } from "../../lib/demo-page.ts";
import { serveStaticSite } from "../../lib/static-site.ts";
import { processorWork } from "./processor-work.ts";
import {
  compareSpeed,
  differentMachine,
  LATE_MS,
  passName,
  savedForRun,
  summarize,
  unmatched,
  type Baseline,
  type Machine,
  type Row,
  type Sample,
} from "./speed-policy.ts";

const ROOT = resolve("dist/web");
const OUT = resolve("dist/phone-speed");
const BASELINE = resolve("config/phone-speed-baseline.json");
const SCHEMES = ["light", "dark"] as const;
type Scheme = (typeof SCHEMES)[number];

interface Screen {
  readonly route: string;
  /** Controls that are pressed and let go, without the click that would follow. */
  readonly press: readonly string[];
  /** What opens, and what shows that it did. */
  readonly open: { readonly by: string; readonly shows: string; readonly close: string };
}
const DIALOG = { shows: "dialog[open]", close: "dialog[open] .detail-dialog-close" } as const;
const SCREENS: readonly Screen[] = [
  {
    route: "overview",
    press: [".notice.banner button", ".value-card-action", ".holdings-list .holding"],
    open: { by: ".portfolio-trend .card-dialog > button", ...DIALOG },
  },
  {
    route: "reports",
    press: [".notice.banner button", ".reports-figure button:nth-of-type(2)", ".report-row .list-row"],
    // Another gain is the list's large change: every row in the window shows another figure.
    open: {
      by: ".reports-figure button:nth-of-type(4)",
      shows: ".reports-figure button:nth-of-type(4)[aria-pressed=true]",
      close: ".reports-figure button:nth-of-type(1)",
    },
  },
  {
    route: DEMO_REPORT,
    press: [".notice.banner button", ".month-summary .card-dialog > button"],
    open: { by: ".month-summary .card-dialog > button", ...DIALOG },
  },
  {
    route: "activity",
    press: [".notice.banner button", ".activity-show button:nth-of-type(3)"],
    // Nothing opens on Activity. Its large change is the view, which puts another list in place of the one there.
    open: {
      by: ".activity-show button:nth-of-type(3)",
      shows: ".activity-show button:nth-of-type(3)[aria-pressed=true]",
      close: ".activity-show button:nth-of-type(1)",
    },
  },
];
/** Frames scrolled, and pixels in each: a quick flick through about three phone screens. */
const SCROLL = { frames: 150, step: 18 } as const;

/** The work of every page and drawing process the browser has started, in millions of instructions. */
type ReadWork = () => Promise<number>;
interface Engine {
  readonly name: string;
  readonly launch: () => Promise<{ readonly browser: Browser; readonly work: ReadWork }>;
}

/** Playwright's WebKit runs its pages in processes of their own, which only the system's process list shows. */
function webkitProcesses(): Map<number, "WebContent" | "GPU"> {
  const build = /webkit-[\w.-]+/.exec(webkit.executablePath())?.[0] ?? "webkit-";
  const found = new Map<number, "WebContent" | "GPU">();
  for (const line of execFileSync("ps", ["-axo", "pid=,command="], { encoding: "utf8" }).split("\n")) {
    if (!line.includes(build)) continue;
    const id = Number.parseInt(line, 10);
    if (line.includes("WebKit.WebContent")) found.set(id, "WebContent");
    else if (line.includes("WebKit.GPU")) found.set(id, "GPU");
  }
  return found;
}

const ENGINES: readonly Engine[] = [
  {
    name: "Chrome",
    launch: async () => {
      const browser = await chromium.launch(chromeLaunch());
      const session = await browser.newBrowserCDPSession();
      const work = async (): Promise<number> => {
        const { processInfo } = await session.send("SystemInfo.getProcessInfo");
        return processorWork(
          processInfo.filter(({ type }) => type === "renderer" || type === "GPU").map(({ id }) => id),
        );
      };
      return { browser, work };
    },
  },
  {
    name: "Safari engine",
    launch: async () => {
      const before = new Set(webkitProcesses().keys());
      const browser = await webkit.launch();
      const work = (): Promise<number> => {
        const own = [...webkitProcesses()].filter(([id]) => !before.has(id));
        if (own.filter(([, kind]) => kind === "GPU").length > 1)
          throw new Error("Another Playwright WebKit started during the measurement. Run this alone.");
        return Promise.resolve(processorWork(own.map(([id]) => id)));
      };
      return { browser, work };
    },
  },
];

/** Draws `frames` frames, running `step` before each, and returns how long each took. */
const INSTALL = `window.__drawFrames = (frames, step) => new Promise((done) => {
  const gaps = [];
  let last = performance.now();
  const tick = () => {
    const now = performance.now();
    gaps.push(now - last);
    last = now;
    if (gaps.length >= frames) return done(gaps);
    step?.();
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
});
window.__scrollThrough = (frames, step) => {
  let direction = 1;
  return window.__drawFrames(frames, () => {
    const end = document.documentElement.scrollHeight - innerHeight;
    if (scrollY >= end - 1) direction = -1;
    else if (scrollY <= 0) direction = 1;
    scrollBy({ top: direction * step, behavior: "instant" });
  });
};
window.__place = (selector) => {
  const box = document.querySelector(selector).getBoundingClientRect();
  scrollBy({ top: box.top + box.height / 2 - innerHeight / 2, behavior: "instant" });
};`;

async function openPage(context: BrowserContext, origin: string, screen: Screen, style: string): Promise<Page> {
  const page = await context.newPage();
  const url = `${origin}/?demo=typical#${screen.route}`;
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await untilTrue(page, screenArrived(url, SCREEN_HEADINGS[screen.route] ?? null));
  if (style !== "")
    await page.evaluate((css) => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets.push(sheet);
    }, style);
  await page.evaluate(INSTALL);
  await delay(WAIT.arrival + WAIT.still);
  return page;
}

async function measureScreen(page: Page, screen: Screen, work: ReadWork): Promise<Record<string, Sample>> {
  const samples: Record<string, Sample> = {};
  const record = async (name: string, act: () => Promise<readonly number[]>): Promise<void> => {
    const before = await work();
    const gaps = await act();
    // The last frames are still being drawn when the page has reported them.
    await delay(WAIT.click);
    samples[name] = { work: (await work()) - before, late: gaps.filter((gap) => gap > LATE_MS).length };
    await delay(WAIT.layout);
  };

  await record("scroll", () =>
    page.evaluate<number[]>(`__scrollThrough(${String(SCROLL.frames)}, ${String(SCROLL.step)})`),
  );

  await page.evaluate(`window.__stopClick = (event) => { event.preventDefault(); event.stopImmediatePropagation(); };
    addEventListener("click", window.__stopClick, true)`);
  let pressWork = 0;
  let pressLate = 0;
  for (const selector of screen.press) {
    await page.evaluate(`__place(${JSON.stringify(selector)})`);
    await delay(WAIT.layout);
    const box = await page.locator(selector).first().boundingBox();
    if (box === null) throw new Error(`${screen.route}: nothing to press at ${selector}.`);
    await page.mouse.move(box.x + box.width / 2, box.y + Math.min(box.height / 2, 40));
    await delay(WAIT.move);
    const before = await work();
    const frames = page.evaluate<number[]>("__drawFrames(40)");
    await page.mouse.down();
    await delay(WAIT.press);
    const seen = await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).matches(":active")`);
    if (seen !== true) throw new Error(`${screen.route}: ${selector} did not take the press.`);
    await delay(WAIT.press);
    await page.mouse.up();
    pressLate += (await frames).filter((gap) => gap > LATE_MS).length;
    await delay(WAIT.click);
    pressWork += (await work()) - before;
  }
  samples["press"] = { work: pressWork, late: pressLate };
  await page.evaluate(`removeEventListener("click", window.__stopClick, true)`);
  await page.mouse.move(1, 1);

  const { by, shows, close } = screen.open;
  await page.evaluate(`__place(${JSON.stringify(by)})`);
  await delay(WAIT.layout);
  await record("open", async () => {
    const press = (selector: string): string => `document.querySelector(${JSON.stringify(selector)}).click()`;
    const opened = await page.evaluate<number[]>(`(${press(by)}, __drawFrames(60))`);
    if ((await page.locator(shows).count()) === 0) throw new Error(`${screen.route}: ${by} opened nothing.`);
    const closed = await page.evaluate<number[]>(`(${press(close)}, __drawFrames(40))`);
    if ((await page.locator(shows).count()) > 0) throw new Error(`${screen.route}: ${close} did not close it again.`);
    return [...opened, ...closed];
  });
  return samples;
}

if (process.platform !== "darwin") throw new Error("Only a Mac counts the instructions this script compares.");
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { save: { type: "boolean" }, rounds: { type: "string" }, style: { type: "string" } },
});
const rounds = Number(values.rounds ?? 3);
if (!Number.isInteger(rounds) || rounds < 1) throw new Error("--rounds takes a whole number from 1 up.");
const style = values.style === undefined ? "" : readFileSync(resolve(values.style), "utf8");
if (values.save === true && style !== "")
  throw new Error("Numbers of a tried look are not saved: they are not the app's.");
const themes = SCHEMES.filter(
  (scheme) => !positionals.some((word) => SCHEMES.includes(word as Scheme)) || positionals.includes(scheme),
);
const names = positionals.filter((word) => !SCHEMES.includes(word as Scheme));
const engines = ENGINES.filter(
  ({ name }) => names.length === 0 || names.some((word) => name.toLowerCase().includes(word.toLowerCase())),
);
if (engines.length === 0) throw new Error(`No engine matches ${names.join(", ")}. Use chrome or safari.`);
if (!existsSync(join(ROOT, "index.html"))) throw new Error("Nothing is built. Run npm run build first.");

const collected = new Map<string, Sample[]>();
const versions: Record<string, string> = {};
const site = await serveStaticSite(ROOT);
try {
  for (const engine of engines) {
    const { browser, work } = await engine.launch();
    versions[engine.name] = browser.version();
    try {
      for (const scheme of themes) {
        // Every round goes through all screens, so a machine that slows down for a while does not hit one screen alone.
        for (let round = 0; round < rounds; round++) {
          for (const screen of SCREENS) {
            const context = await browser.newContext({
              viewport: { width: 390, height: 844 },
              deviceScaleFactor: 3,
              isMobile: true,
              hasTouch: true,
              serviceWorkers: "block",
              colorScheme: scheme,
              reducedMotion: "no-preference",
            });
            try {
              await context.addInitScript(DEMO_START);
              await context.route(
                (url) => !site.owns(url.href),
                (route) => route.abort(),
              );
              const page = await openPage(context, site.origin, screen, style);
              for (const [action, sample] of Object.entries(await measureScreen(page, screen, work))) {
                const key = `${passName(engine.name, scheme)}${screen.route}, ${action}`;
                collected.set(key, [...(collected.get(key) ?? []), sample]);
              }
            } finally {
              await context.close();
            }
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  site.close();
}

const rows: Record<string, Row> = Object.fromEntries([...collected].map(([key, samples]) => [key, summarize(samples)]));
const machine: Machine = {
  chip: cpus()[0]?.model ?? "unknown",
  system: `${process.platform} ${release()}`,
  engines: versions,
};
const saved = existsSync(BASELINE) ? (JSON.parse(readFileSync(BASELINE, "utf8")) as Baseline) : null;
const leftOut = ENGINES.flatMap((engine) =>
  SCHEMES.filter((scheme) => !engines.includes(engine) || !themes.includes(scheme)).map((scheme) =>
    passName(engine.name, scheme),
  ),
);
const strange = saved === null ? [] : differentMachine(machine, saved.machine);
mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, "report.json"),
  `${JSON.stringify({ machine, rounds, style: values.style ?? null, rows, samples: Object.fromEntries(collected) }, null, 2)}\n`,
);

if (values.save === true) {
  const all = engines.length === ENGINES.length && themes.length === SCHEMES.length;
  if (strange.length > 0 && !all)
    throw new Error(
      `${strange.join("; ")}. Save every engine and theme at once, so one file holds one machine's numbers.`,
    );
  // Numbers this run measured again are replaced as a whole, so an action that is gone does not stay in the file.
  const answered = savedForRun(saved?.rows ?? {}, leftOut);
  const kept =
    strange.length > 0 || saved === null
      ? { rows: {}, engines: {} }
      : {
          rows: Object.fromEntries(Object.entries(saved.rows).filter(([action]) => answered[action] === undefined)),
          engines: saved.machine.engines,
        };
  const next: Baseline = {
    machine: { ...machine, engines: { ...kept.engines, ...versions } },
    revision: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    date: new Date().toISOString().slice(0, 10),
    rounds,
    rows: Object.fromEntries(Object.entries({ ...kept.rows, ...rows }).sort(([a], [b]) => a.localeCompare(b))),
  };
  writeFileSync(BASELINE, `${JSON.stringify(next, null, 2)}\n`);
  console.log(
    `Saved ${String(Object.keys(rows).length)} numbers of ${machine.chip} to config/phone-speed-baseline.json.`,
  );
} else {
  const compared = compareSpeed(rows, saved?.rows ?? {});
  for (const { action, now, saved: before, change, slower } of compared) {
    const against =
      before === null
        ? "no saved number"
        : `${String(before.work)} saved, ${change >= 0 ? "+" : "\u2212"}${String(Math.abs(Math.round(change * 100)))}%`;
    console.log(
      `${slower ? "SLOWER " : ""}${action}: ${String(now.work)} million instructions (rounds within ${String(now.spread)}), ${String(now.late)} late frames (not judged); ${against}`,
    );
  }
  const slower = compared.filter((row) => row.slower);
  const missing = unmatched(rows, savedForRun(saved?.rows ?? {}, leftOut));
  if (saved === null) throw new Error("There are no saved numbers to compare with. Save them with --save.");
  if (strange.length > 0)
    throw new Error(`These numbers cannot be compared: ${strange.join("; ")}. Save new ones with --save.`);
  if (missing.length > 0) {
    console.error(
      `Phone speed: ${String(missing.length)} actions cannot be compared.\n  ${missing.join("\n  ")}\nSave the numbers of the last accepted commit with --save.`,
    );
    process.exitCode = 1;
  }
  if (slower.length > 0) {
    console.error(`Phone speed: ${String(slower.length)} of ${String(compared.length)} actions are slower than saved.`);
    process.exitCode = 1;
  } else if (missing.length === 0)
    console.log(`Phone speed: none of ${String(compared.length)} actions is slower than saved.`);
}
