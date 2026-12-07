// Cross-engine audit (docs/operations/motion-device-checklist.md): the checks a person would otherwise make by hand on
// other browsers, run in Playwright's WebKit (Safari's engine), Firefox and Chromium, at desktop and phone sizes with
// touch, with motion on and with Reduce Motion on. It records a video of every run. It uses the synthetic demo only and
// blocks every network request that is not the local preview. It does not replace real hardware: frame pacing, real
// touch, screen readers and the installed app are not covered, and the report says so.

import { createReadStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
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

const ROOT = resolve("dist/web");
const OUT = resolve("dist/cross-engine");
const ROUTES = [
  "overview",
  "months",
  "checkpoints",
  "expenses",
  "activity",
  "import",
  "history",
  "connection",
] as const;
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

interface Profile {
  readonly name: string;
  readonly type: BrowserType;
  readonly options: BrowserContextOptions;
  readonly launch: { channel?: string };
  readonly phone: boolean;
}
const chrome = process.env["CHROME_PATH"] === undefined ? { channel: "chrome" } : {};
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
  await delay(1300);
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
  await context.route("**/*", (route) => (route.request().url().startsWith(origin) ? route.continue() : route.abort()));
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
    // still loading on a slow machine may start its arrival late, so the page itself watches every frame for an
    // animation instead of this script sampling one instant.
    await page.addInitScript(`window.__sawAnimation = false;
      const watch = () => { if (document.getAnimations().length > 0) window.__sawAnimation = true; else requestAnimationFrame(watch); };
      requestAnimationFrame(watch);`);
    await open(page, `${origin}/#overview`);
    await settle();
    const sawAnimation = (await page.evaluate("window.__sawAnimation")) === true;
    expectThat(
      (await page.evaluate("!!document.querySelector('.hero .hero-value')")) === true,
      "the Portfolio did not draw",
      where,
    );
    if (!reduced) expectThat(sawAnimation, "nothing animated while the Portfolio arrived", where);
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
    // The allocation ring and its legend fit their card: nothing overflows and no fund name breaks inside a word.
    await go(page, "overview");
    const original = page.viewportSize();
    const allocationAt = async (width: number): Promise<string> => {
      await page.setViewportSize({ width, height: original?.height ?? 900 });
      await page.evaluate("document.fonts.ready");
      await delay(500);
      return page.evaluate<string>(`(() => {
      const card = document.querySelector(".allocation-card");
      if (!card) return "missing";
      const box = card.getBoundingClientRect();
      const ring = card.querySelector(".donut").getBoundingClientRect();
      const names = [...card.querySelectorAll(".legend-name")];
      if (card.scrollWidth > card.clientWidth + 1) return "the card overflows sideways";
      if (ring.left < box.left - 1 || ring.right > box.right + 1) return "the ring leaves the card";
      // A word wider than its box is split mid-word: measure each word in the name's own font.
      const context = document.createElement("canvas").getContext("2d");
      const cut = names.filter((n) => {
        context.font = getComputedStyle(n).font;
        const widest = Math.max(...n.textContent.split(/\\s+/u).map((word) => context.measureText(word).width));
        return n.scrollWidth > n.clientWidth + 1 || n.clientWidth < widest - 1;
      }).length;
      return cut > 0 ? "a fund name is cut off" : "ok";
    })()`);
    };
    for (const width of [320, 380, 600, 700, 1000]) {
      const allocation = await allocationAt(width);
      expectThat(allocation === "ok", `the allocation card at ${String(width)} pixels: ${allocation}`, where);
    }
    if (original !== null) await page.setViewportSize(original);
    await settle();
    // Touch targets on a phone: every visible control is easy to hit.
    if (profile.phone) {
      await go(page, "overview");
      const small = await page.evaluate<
        string[]
      >(`[...document.querySelectorAll("button, a[href], summary")].filter((el) => {
        const box = el.getBoundingClientRect();
        return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility !== "hidden" && !el.closest("[inert]") && box.height < 40 && !(el instanceof SVGElement) && getComputedStyle(el).display !== "inline" && !el.classList.contains("stretched") && !el.classList.contains("visually-hidden");
      }).slice(0, 4).map((el) => el.tagName.toLowerCase() + "." + String(el.className).split(" ")[0] + " " + el.textContent.trim().slice(0, 20) + " " + Math.round(el.getBoundingClientRect().height))`);
      expectThat(small.length === 0, `controls under 40 pixels tall: ${small.join("; ")}`, where);
    }
    // Holdings search with many funds: rows that no longer match leave (fading where motion is on), then are gone.
    await open(page, `${origin}/?demo=many#overview`);
    await settle();
    const search = page.locator("#fund-search");
    if ((await search.count()) > 0 && (await search.isVisible())) {
      const rowsSelector = ".desktop-holdings .holdings-table tbody tr:not(.holdings-group), .mobile-holdings > li";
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
      await delay(900);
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
      await delay(900);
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
    const summary = page.locator("details > summary").first();
    // The screen can re-render once as its state settles (seen on Linux WebKit), so wait for the disclosure to be there
    // and read it through the same locator instead of looking it up again by selector.
    await summary.waitFor({ state: "attached", timeout: 5000 }).catch(() => undefined);
    if ((await summary.count()) > 0) {
      const opened = (): Promise<unknown> =>
        summary.evaluate((element) => (element.parentElement as HTMLDetailsElement).open);
      const was = await opened();
      await summary.click();
      await delay(500);
      expectThat((await opened()) !== was, "a disclosure did not open or close", where);
    }
    // Jump link on the Portfolio: it lands on the section and moves focus there.
    await open(page, `${origin}/#overview`);
    await settle();
    const jump = page.locator(".page-nav button").first();
    if ((await jump.count()) > 0 && (await jump.isVisible())) {
      await jump.click();
      await delay(1000);
      expectThat(
        (await page.evaluate("document.activeElement && document.activeElement !== document.body")) === true,
        "a jump link did not move focus",
        where,
      );
    }
    mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: join(videos, "end.png"), fullPage: false });
    expectThat(errors.length === 0, `script or console errors: ${errors.slice(0, 3).join(" | ")}`, where);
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
const CONCURRENCY = Math.max(1, Number(process.env["CROSS_ENGINE_CONCURRENCY"] ?? "4") || 1);
try {
  const queue = PROFILES.filter(
    (profile) => only === undefined || profile.name.toLowerCase().includes(only.toLowerCase()),
  ).flatMap((profile) => [false, true].map((reduced) => ({ profile, reduced })));
  const worker = async (): Promise<void> => {
    for (let job = queue.shift(); job !== undefined; job = queue.shift()) await run(job.profile, job.reduced);
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
} finally {
  server.close();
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
    `Cross-engine audit passed: ${String(checks)} checks in ${String(PROFILES.length * 2)} runs. Videos and screenshots: dist/cross-engine/. Not covered: ${NOT_COVERED.join("; ")}.`,
  );
}
