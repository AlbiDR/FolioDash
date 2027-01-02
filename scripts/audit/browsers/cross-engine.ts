// Cross-engine audit (docs/operations/motion-device-guide.md): the checks a person would otherwise make by hand on
// other browsers, run in Playwright's WebKit (Safari's engine), Firefox and Chromium, at desktop and phone sizes with
// touch, with motion on and with Reduce Motion on. It records a video of every run. It uses the synthetic demo only and
// blocks every network request that is not the local preview. It does not replace real hardware: frame pacing, real
// touch, screen readers and the installed app are not covered, and the report says so.

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
import { chromeLaunch } from "../../lib/chrome.ts";
import { takeCores } from "../../lib/machine/cpu-budget.ts";
import { serveStaticSite } from "../../lib/static-site.ts";
import {
  type Browser,
  type BrowserContextOptions,
  type BrowserType,
  type Page,
  chromium,
  devices,
  firefox,
  webkit,
} from "playwright";
import { WAIT, untilTrue } from "../../lib/audit-timing.ts";
import { DEMO_REPORT } from "../../lib/demo-page.ts";
import { atRest, sawArrival, WATCH_ARRIVAL } from "./arrival-probe.ts";
import { policyProblems } from "./content-security-probe.ts";
import { hideWhileFundOpens } from "./page-change-probe.ts";
import { pressesDuringThemeChange, themeChangeOnNotice, themeJumps } from "./theme-change-probe.ts";
import { HOLDINGS_FIT } from "./holdings-fit-probe.ts";
import { inspectShareBar } from "./holdings-share-probe.ts";
import { SMALL_TOUCH_TARGETS } from "./touch-target-probe.ts";

const ROOT = resolve("dist/web");
const OUT = resolve("dist/cross-engine");
const ROUTES = [
  "overview",
  "reports",
  DEMO_REPORT,
  "checkpoints",
  "expenses",
  "activity",
  "import",
  "history",
  "connection",
] as const;

interface Profile {
  readonly name: string;
  readonly type: BrowserType;
  readonly options: BrowserContextOptions;
  readonly launch: { channel?: string; executablePath?: string };
  readonly phone: boolean;
}
const chrome = chromeLaunch();
const PROFILES: readonly Profile[] = [
  {
    name: "Safari engine, desktop",
    type: webkit,
    options: { viewport: { width: 1440, height: 900 } },
    launch: {},
    phone: false,
  },
  {
    name: "Safari engine, iPhone 15",
    type: webkit,
    options: { ...devices["iPhone 15"] },
    launch: {},
    phone: true,
  },
  {
    name: "Firefox, desktop",
    type: firefox,
    options: { viewport: { width: 1440, height: 900 } },
    launch: {},
    phone: false,
  },
  {
    name: "Chrome, Pixel 7",
    type: chromium,
    options: { ...devices["Pixel 7"] },
    launch: chrome,
    phone: true,
  },
];

/** One core for each of the browsers below, and fewer browsers while another session works. */
const cores = await takeCores({ most: 4, least: 3 });
const site = await serveStaticSite(ROOT);
const { origin } = site;

const findings: string[] = [];
const notes: string[] = [];
let checks = 0;
function expectThat(condition: boolean, label: string, where: string): void {
  checks += 1;
  if (!condition) findings.push(`${where}: ${label}`);
}

/** Anything still moving, or set up to move, for longer than a millisecond. */
const MOTION_IN_PAGE = `(() => {
  const ms = (list) => list.split(",").map((part) => { const s = part.trim(); return s.endsWith("ms") ? parseFloat(s) : parseFloat(s) * 1000; });
  const found = new Set();
  for (const el of document.querySelectorAll("*")) {
    for (const pseudo of ["", "::before", "::after"]) {
      const style = getComputedStyle(el, pseudo || null);
      if (style.transitionProperty !== "none" && ms(style.transitionDuration).some((v) => v > 1)) found.add("transition " + el.tagName.toLowerCase() + "." + String(el.className).split(" ")[0] + pseudo);
      if (style.animationName !== "none" && ms(style.animationDuration).some((v) => v > 1)) found.add("animation " + el.tagName.toLowerCase() + "." + String(el.className).split(" ")[0] + pseudo + " " + style.animationName);
    }
  }
  return [...found].slice(0, 6);
})()`;

/** Everything on a page has stopped moving by this time. */
async function settle(): Promise<void> {
  await delay(WAIT.still);
}

/**
 * Opens a page and waits only until its document is parsed. Four browsers run at once on a two-core runner, and a page
 * that is still starting there can take longer than Playwright's thirty seconds to fire `load`, although it is fine; the
 * checks that follow wait for what they need. One timed-out open is tried again, and a second one is a real failure.
 */
async function open(page: Page, url: string): Promise<void> {
  const options = { waitUntil: "domcontentloaded", timeout: 60_000 } as const;
  try {
    await page.goto(url, options);
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "TimeoutError") throw error;
    await page.goto(url, options);
  }
}

async function go(page: Page, route: string, demo = ""): Promise<void> {
  await page.evaluate(
    ([target, variant]) => {
      if (variant === "") location.hash = target;
      else location.href = `${location.pathname}?demo=${variant}#${target}`;
    },
    [route, demo] as const,
  );
  await settle();
}

async function openPage(browser: Browser, options: BrowserContextOptions, reduced: boolean, videos: string) {
  const context = await browser.newContext({
    ...options,
    reducedMotion: reduced ? "reduce" : "no-preference",
    serviceWorkers: "block",
    recordVideo: { dir: videos },
  });
  await context.route("**/*", (route) => (site.owns(route.request().url()) ? route.continue() : route.abort()));
  return { context, page: await context.newPage() };
}

async function run(profile: Profile, reduced: boolean): Promise<void> {
  const where = `${profile.name}, ${reduced ? "Reduce Motion" : "motion on"}`;
  const videos = join(OUT, `${profile.name}${reduced ? " reduced" : ""}`.replace(/[^a-z0-9]+/giu, "-").toLowerCase());
  mkdirSync(videos, { recursive: true });
  const browser = await profile.type.launch({
    headless: true,
    ...profile.launch,
  });
  // Until the try below owns the browser, a failed setup step must close it, or it outlives the run.
  const { context, page } = await openPage(browser, profile.options, reduced, videos).catch(async (error: unknown) => {
    await browser.close();
    throw error;
  });
  const errors: string[] = [];
  // WebKit reports this when a resize reflows content that is itself observed. It is the specification's own benign
  // notice (nothing was lost; the next frame delivers it), so it is not an error of the page.
  page.on("pageerror", (error) => {
    if (!/ResizeObserver loop/iu.test(error.message)) errors.push(error.message);
  });
  // The app asks for `interactive-widget=resizes-content` on purpose (the layout follows the on-screen keyboard where an
  // engine supports it). Playwright's Linux WebKit is older than Safari and says it ignores that key. That one notice is
  // tolerated from that one engine on that one platform; any other engine reporting it is an error, and the cold open
  // below checks that the app still asks for the hint, so the tolerance can never hide a changed or missing tag.
  const olderWebKit = profile.type === webkit && process.platform === "linux";
  page.on("console", (message) => {
    const text = message.text();
    if (message.type() !== "error" || /Failed to load resource|NetworkError|net::/iu.test(text)) return;
    if (olderWebKit && /^Viewport argument key "interactive-widget" not recognized and ignored\.?$/u.test(text)) return;
    errors.push(text);
  });
  try {
    // Cold open: it draws, it fits the screen, and where motion is on the engine really animates it. A page that is
    // still loading on a slow machine may start its arrival late, so the page itself notes it (arrival-probe.ts).
    await page.addInitScript(`${WATCH_ARRIVAL}
      const readFirstInset = () => {
        const nav = document.querySelector('.page-nav');
        const header = document.querySelector('.topbar');
        if (!nav || !header) { requestAnimationFrame(readFirstInset); return; }
        // Read as soon as this frame has been drawn. Inside the frame callback the layout observers have not run yet, so a
        // value that is corrected before anything is painted read as late on a busy machine.
        const drawn = new MessageChannel();
        drawn.port1.onmessage = () => {
          const headerStyle = getComputedStyle(header);
          const bottom = header.getBoundingClientRect().height + parseFloat(headerStyle.top);
          window.__firstInsetClearsHeader = headerStyle.position !== 'sticky' || parseFloat(getComputedStyle(nav).top) >= bottom;
        };
        drawn.port2.postMessage(0);
      };
      requestAnimationFrame(readFirstInset);`);
    await open(page, `${origin}/#overview`);
    // The section navigation may arrive after the fixed wait on a loaded runner; its first frame is what is judged.
    await untilTrue(page, "window.__firstInsetClearsHeader !== undefined");
    await settle();
    expectThat(
      (await page.evaluate("!!document.querySelector('.hero .hero-value')")) === true,
      "the Portfolio did not draw",
      where,
    );
    if (!reduced) expectThat(await sawArrival(page), "nothing animated while the Portfolio arrived", where);
    expectThat(
      (await page.evaluate("window.__firstInsetClearsHeader")) === true,
      "the section navigation used a late inset during its first frame",
      where,
    );
    expectThat(
      (await page.evaluate(
        "document.querySelector('meta[name=viewport]')?.content.includes('interactive-widget=resizes-content')",
      )) === true,
      "the viewport no longer asks for interactive-widget=resizes-content",
      where,
    );
    for (const route of ROUTES) {
      await go(page, route);
      const here = `${where}, ${route}`;
      expectThat(
        (await page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1")) === true,
        "the page scrolls sideways",
        here,
      );
      expectThat(
        (await page.evaluate(
          "document.activeElement?.id !== '' && document.activeElement !== document.body || !!document.querySelector('main, .screen')",
        )) === true,
        "focus and content were lost after navigating",
        here,
      );
      if (reduced) {
        const moving = await page.evaluate<string[]>(MOTION_IN_PAGE);
        expectThat(moving.length === 0, `Reduce Motion left motion on: ${moving.join(", ")}`, here);
      }
    }
    // Holdings fits its card at every width: nothing overflows sideways, the share bar and each fund's container stay
    // inside it and no fund name breaks inside a word.
    await go(page, "overview");
    const original = page.viewportSize();
    // Read once the card has come to rest at the new width: the cards glide to it as real layout (motion-layer.md), and on
    // a slow runner a fixed wait could read a fund's container mid-glide. A card that never fits still fails.
    const holdingsAt = async (width: number): Promise<string> => {
      await page.setViewportSize({ width, height: original?.height ?? 900 });
      await page.evaluate("document.fonts.ready");
      await delay(WAIT.engineStep);
      // Out of sight, it is not drawn until the resize is over (shared/ui/window/hold-unseen.ts).
      await untilTrue(page, `document.querySelector("[data-waiting]") === null`, WAIT.still).catch(() => undefined);
      await untilTrue(page, `${HOLDINGS_FIT} === "ok"`, WAIT.still).catch(() => undefined);
      return page.evaluate<string>(HOLDINGS_FIT);
    };
    for (const width of [320, 380, 600, 700, 1000]) {
      const holdings = await holdingsAt(width);
      expectThat(holdings === "ok", `the Holdings card at ${String(width)} pixels: ${holdings}`, where);
    }
    if (original !== null) await page.setViewportSize(original);
    await settle();
    // Touch targets on a phone: every visible control is easy to hit (touch-target-probe.ts).
    if (profile.phone) {
      await go(page, "overview");
      const small = await page.evaluate<string[]>(SMALL_TOUCH_TARGETS);
      expectThat(small.length === 0, `controls under 40 pixels tall: ${small.join("; ")}`, where);
    }
    // Holdings search with many funds: rows that no longer match leave (fading where motion is on), then are gone.
    await open(page, `${origin}/?demo=many#overview`);
    await settle();
    // The bar is judged by its position, so the card has to have landed first.
    expectThat(await atRest(page, ".holdings-share"), "the many-funds Portfolio never came to rest", where);
    const shareBarProblems = await page.evaluate(inspectShareBar);
    expectThat(shareBarProblems.length === 0, `Holdings share bar: ${shareBarProblems.join("; ")}`, where);
    // A window resized while the section bar is pinned leaves it on its surface (owner, 2026-12-26: it was lost there).
    const view = page.viewportSize();
    if (view !== null) {
      await page.evaluate(() => {
        const card = document.querySelector(".portfolio-holdings");
        scrollTo({ top: scrollY + (card?.getBoundingClientRect().top ?? 0) + 300, behavior: "instant" });
      });
      for (const width of [1100, 960, 800, 700, 390, 1000, 1300, view.width]) {
        await page.setViewportSize({ width, height: view.height });
        await page.waitForTimeout(WAIT.layout);
        // Its cards may still be on their way to the new layout, and a slow runner drew no frame for over 1.5 seconds here
        // (2026-12-26), so it has the time a slow runner may take. It ends as
        // soon as the bar is right, and a bar that never gets it right still fails.
        const judged = await untilTrue(
          page,
          () => {
            const bar = document.querySelector<HTMLElement>(".page-nav");
            if (bar === null) return false;
            const onLine = Math.abs(bar.getBoundingClientRect().top - parseFloat(getComputedStyle(bar).top)) < 1;
            return bar.dataset["pinned"] === String(onLine);
          },
          WAIT.slowStart,
        ).then(
          () => true,
          () => false,
        );
        // What it measured, so a failure on another machine can be told apart from a slow one.
        const measured = judged
          ? ""
          : await page.evaluate(() => {
              const bar = document.querySelector<HTMLElement>(".page-nav");
              if (bar === null) return "there is no section bar";
              const room = bar.parentElement?.getBoundingClientRect();
              const said = bar.dataset["pinned"] ?? "nothing";
              return `its top at ${String(bar.getBoundingClientRect().top)}, its line at ${getComputedStyle(bar).top}, pinned ${said}, its room ends at ${String(room?.bottom)}, scrolled ${String(scrollY)} of ${String(document.documentElement.scrollHeight)} in a window of ${String(innerWidth)} by ${String(innerHeight)}`;
            });
        expectThat(
          judged,
          `the section bar lost its surface when the window became ${String(width)}px wide: ${measured}`,
          where,
        );
      }
      await page.evaluate(() => {
        scrollTo({ top: 0, behavior: "instant" });
      });
    }
    const search = page.locator("#holdings-search");
    if ((await search.count()) > 0 && (await search.isVisible())) {
      const rowsSelector = ".holdings-list > li";
      const visibleRows = async (): Promise<number> =>
        Number(
          await page.evaluate(
            `[...document.querySelectorAll(${JSON.stringify(rowsSelector)})].filter((el) => el.getBoundingClientRect().height > 0).length`,
          ),
        );
      const before = await visibleRows();
      await page.evaluate(
        `window.__sawLeaving = false; new MutationObserver(() => { if (document.querySelector('.row-leaving')) window.__sawLeaving = true; }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] })`,
      );
      await search.fill("Fund A");
      await delay(WAIT.arrival);
      const after = await visibleRows();
      expectThat(
        after < before && after > 0,
        `a search should narrow the list (${String(before)} to ${String(after)})`,
        where,
      );
      const saw = (await page.evaluate("window.__sawLeaving")) === true;
      expectThat(
        saw === !reduced,
        reduced ? "a row faded out under Reduce Motion" : "removed rows did not fade out",
        where,
      );
      expectThat(
        (await page.evaluate("!document.querySelector('.row-leaving')")) === true,
        "a leaving row never went away",
        where,
      );
      await search.fill("");
      await delay(WAIT.arrival);
      expectThat((await visibleRows()) === before, "clearing the search did not bring every row back", where);
    } else notes.push(`${where}: the search box was not shown at this size`);
    // Privacy: the amounts hide at once, and nothing fades on the masked text.
    const privacy = page.locator(".privacy-toggle").first();
    if ((await privacy.count()) > 0 && (await privacy.isVisible())) {
      const pressed = await privacy.getAttribute("aria-pressed");
      await privacy.click();
      expectThat((await privacy.getAttribute("aria-pressed")) !== pressed, "the privacy toggle did not switch", where);
      await go(page, "overview");
      await privacy.click();
    }
    // Disclosures open and close.
    await go(page, "connection");
    // The Portfolio has a disclosure of its own, which a slow runner still shows for a moment and then takes away.
    await page.locator("h1", { hasText: "Your data" }).waitFor({ state: "attached" });
    const summary = page.locator("details > summary").first();
    // The screen can re-render once as its state settles (seen on Linux WebKit), so wait for the disclosure to be there
    // and read it through the same locator instead of looking it up again by selector.
    await summary.waitFor({ state: "attached", timeout: 5000 }).catch(() => undefined);
    if ((await summary.count()) > 0) {
      const opened = (): Promise<unknown> =>
        summary.evaluate((element) => (element.parentElement as HTMLDetailsElement).open);
      const was = await opened();
      await summary.click();
      // A close stays open while its height shrinks (use-unfold.ts, about a third of a second), so wait for the
      // change rather than a fixed step a slow runner can outlast. One that never opens or closes still fails.
      const deadline = Date.now() + WAIT.still;
      while ((await opened()) === was && Date.now() < deadline) await delay(50);
      expectThat((await opened()) !== was, "a disclosure did not open or close", where);
    }
    // The Portfolio, opened afresh and still: a theme change leaves the sample notice alone, during the reveal and when
    // it ends (theme-change-probe.ts), and a jump link lands on its section and moves focus there.
    await open(page, `${origin}/#overview`);
    await settle();
    const themed = await themeChangeOnNotice(page);
    await settle();
    if (themed === null) notes.push(`${where}: the sample notice or the theme control was not shown`);
    else
      expectThat(
        themed.started.length === 0 && themed.moved === 0,
        `a theme change moved the sample notice (${String(themed.moved)} frames) or started on it: ${themed.started.join(", ")}`,
        where,
      );
    const lost = await pressesDuringThemeChange(page, profile.phone);
    if (lost === null) notes.push(`${where}: the theme control or the amounts button was not shown`);
    else expectThat(lost.length === 0, `presses during a theme change: ${lost.join("; ")}`, where);
    if (profile.type === chromium && !reduced) {
      const jumped = await themeJumps(browser, `${origin}/#overview`);
      expectThat(jumped.length === 0, `the new theme did not spread, it jumped: ${jumped.join("; ")}`, where);
    }
    const jump = page.locator(".page-nav button").first();
    if ((await jump.count()) > 0 && (await jump.isVisible())) {
      await jump.click();
      await delay(WAIT.jump);
      expectThat(
        (await page.evaluate("document.activeElement && document.activeElement !== document.body")) === true,
        "a jump link did not move focus",
        where,
      );
    }
    // Hiding the amounts while a fund opens takes the pictures of the page change away with them.
    const told = await hideWhileFundOpens(page);
    if (told === null) notes.push(`${where}: no fund to open or no amounts button`);
    else expectThat(told.length === 0, `hiding amounts while a fund opens: ${told.join("; ")}`, where);
    // The browser itself refuses what the app never needs, and nothing it does need (docs/operations/content-security-policy.md).
    const policy = await policyProblems(context, `${origin}/#overview`);
    expectThat(policy.length === 0, `the Content Security Policy: ${policy.join("; ")}`, where);
    // Read before the picture is taken: Playwright adds a style tag for it in WebKit, which the policy refuses.
    expectThat(errors.length === 0, `script or console errors: ${errors.slice(0, 3).join(" | ")}`, where);
    mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: join(videos, "end.png"), fullPage: false });
  } finally {
    await context.close();
    await browser.close();
  }
}

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const only = process.argv[2];
// The eight runs share nothing (each has its own browser and context) and spend most of their time in fixed waits, so
// they run side by side. Run alone they took about four minutes on the CI runner, which set the release time.
// CROSS_ENGINE_CONCURRENCY=1 restores the one-at-a-time order for debugging a flaky run.
const CONCURRENCY = Math.max(1, Number(process.env["CROSS_ENGINE_CONCURRENCY"] ?? cores ?? 4) || 1);
const selected = PROFILES.filter(
  (profile) => only === undefined || profile.name.toLowerCase().includes(only.toLowerCase()),
);
// A name that matches no profile (a renamed CI matrix value, a typo) must fail, not pass after running nothing.
if (selected.length === 0) {
  site.close();
  throw new Error(
    `No profile matches ${String(only)}. Use part of one of ${PROFILES.map((profile) => profile.name).join(", ")}.`,
  );
}
const runs = selected.length * 2;
try {
  const queue = selected.flatMap((profile) => [false, true].map((reduced) => ({ profile, reduced })));
  const worker = async (): Promise<void> => {
    for (let job = queue.shift(); job !== undefined; job = queue.shift()) await run(job.profile, job.reduced);
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
} finally {
  site.close();
}
const NOT_COVERED = [
  "real hardware frame pacing and real touch input",
  "screen readers (VoiceOver, TalkBack, NVDA)",
  "the installed app and its update flow",
  "Safari and Firefox as whole products (the engines are tested)",
];
writeFileSync(
  join(OUT, "report.json"),
  JSON.stringify({ checks, findings, notes, notCovered: NOT_COVERED }, undefined, 2),
);
for (const note of notes) console.log(`note: ${note}`);
if (findings.length > 0) {
  console.error(`Cross-engine audit failed with ${String(findings.length)} findings:\n${findings.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(
    `Cross-engine audit passed: ${String(checks)} checks in ${String(runs)} runs. Videos and screenshots: dist/cross-engine/. Not covered: ${NOT_COVERED.join("; ")}.`,
  );
}
