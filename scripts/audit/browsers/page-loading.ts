// Pages that load apart from the startup file, on the built app: a page change never shows an empty page or disturbs the
// navigation, and a press that waits for its page cannot lose unsaved entries or leave the wrong page selected.
//   npm run audit:page-loading [-- Chrome | "Safari engine"]
import assert from "node:assert/strict";
import process from "node:process";
import { type Browser, type Page, chromium, webkit } from "playwright";
import { DEMO_REPORT, DEMO_START, screenArrived } from "../../lib/demo-page.ts";
import { untilTrue, WAIT } from "../../lib/audit-timing.ts";
import { takeCores } from "../../lib/machine/cpu-budget.ts";
import { serveStaticSite } from "../../lib/static-site.ts";

const ENGINES = [
  { name: "Chrome", launch: () => chromium.launch({ channel: "chrome" }) },
  { name: "Safari engine", launch: () => webkit.launch() },
] as const;
const PAGES = [
  "fund",
  "reports",
  DEMO_REPORT,
  "checkpoints",
  "activity",
  "expenses",
  "import",
  "history",
  "connection",
] as const;
/** The files the pages above load in the background. A slow runner may need far longer for them than a fast one. */
const FILES = [
  "fund-view",
  "reports-view",
  "report-view",
  "checkpoints-view",
  "activity-view",
  "expenses-view",
  "import-view",
  "history-view",
  "account-view",
  "expense-data-tools",
];
const ALL_LOADED = `${JSON.stringify(FILES)}.every((file) => performance.getEntriesByType("resource").some(({ name }) => name.includes("/" + file + "-") && name.endsWith(".js")))`;

const only = process.argv[2];
const engines = ENGINES.filter((engine) => only === undefined || engine.name === only);
assert.ok(engines.length > 0, `No engine is named ${String(only)}.`);
// Three pages work at once below.
await takeCores({ most: 3, least: 3 });
const site = await serveStaticSite("dist/web");

/** Opens a page of the demo. `hold` keeps the Expenses code back until the returned function is called. */
async function open(browser: Browser, route: string, title: string, width: number, hold: boolean) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block" });
  await context.route("**/*", (request) => (site.owns(request.request().url()) ? request.continue() : request.abort()));
  await context.addInitScript(DEMO_START);
  const page = await context.newPage();
  let release: () => void = () => undefined;
  if (hold) {
    const released = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/expenses-view[^/]*\.js/, async (request) => {
      await released;
      await request.continue();
    });
  }
  const url = `${site.origin}/?demo=typical#${route}`;
  await page.goto(url);
  await untilTrue(page, screenArrived(url, title));
  return {
    page,
    release: () => {
      release();
    },
    close: () => context.close(),
  };
}

/**
 * Changes the page and looks at every frame until it has changed, and for `during` milliseconds at the least. A slow runner
 * can take longer than that to change it, and every frame on the way is looked at all the same.
 */
function watchChange(page: Page, route: string, during: number) {
  return page.evaluate(
    async ({ route, during }) => {
      const main = document.querySelector("#main-content");
      if (main === null) throw new Error("The page has no main content.");
      const navs = [...document.querySelectorAll("nav")].filter(
        (nav) => nav.closest("main") === null && nav.getClientRects().length > 0,
      );
      const drawn = (nav: Element): string => {
        const box = nav.getBoundingClientRect();
        return [box.x, box.y, box.width, box.height].map(Math.round).join() + String(nav.querySelectorAll("a").length);
      };
      const before = navs.map(drawn);
      const from = document.title;
      let empty = 0;
      let disturbed = 0;
      let notice = false;
      const fund = document.querySelector('a[href^="#fund/"]')?.getAttribute("href") ?? "";
      window.location.hash = route === "fund" ? fund : route;
      const start = performance.now();
      await new Promise<void>((resolve) => {
        const look = (): void => {
          const words = main.textContent;
          if (words === "") empty++;
          if (words.includes("Loading view")) notice = true;
          if (navs.some((nav, index) => !nav.isConnected || drawn(nav) !== before[index])) disturbed++;
          const passed = performance.now() - start;
          if (passed < during || (document.title === from && passed < 10_000)) requestAnimationFrame(look);
          else resolve();
        };
        look();
      });
      return { navs: navs.length, empty, disturbed, notice, changed: document.title !== from };
    },
    { route, during },
  );
}

const selected = (page: Page): Promise<string | null> =>
  page.evaluate(() => {
    const link = [...document.querySelectorAll('nav a[aria-current="page"]')].find(
      (found) => found.closest("main") === null && found.getClientRects().length > 0,
    );
    return link?.getAttribute("href") ?? null;
  });

async function changesWithoutGap(browser: Browser, width: number, where: string): Promise<void> {
  // The pages load side by side, which is mostly waiting, and are then watched one at a time.
  const opened = await Promise.all(
    PAGES.map(async (route) => ({ route, ...(await open(browser, "overview", "Portfolio", width, false)) })),
  );
  for (const { route, page, close } of opened) {
    await untilTrue(page, ALL_LOADED);
    await page.waitForTimeout(WAIT.transition);
    const seen = await watchChange(page, route, 700);
    assert.deepEqual(
      seen,
      { navs: 1, empty: 0, disturbed: 0, notice: false, changed: true },
      `${where}, ${String(width)}px, ${route}`,
    );
    await close();
  }
}

async function slowPageSaysSo(browser: Browser, where: string): Promise<void> {
  const { page, release, close } = await open(browser, "overview", "Portfolio", 390, true);
  const seen = await watchChange(page, "expenses", 1200);
  assert.deepEqual(seen, { navs: 1, empty: 0, disturbed: 0, notice: true, changed: true }, `${where}, slow page`);
  release();
  await page.waitForSelector(".expense-entry");
  await close();
}

/**
 * Import with a fund to type in, and Expenses not loaded yet. Its name can be typed while amounts are hidden. A typed
 * statement is kept on the device, and then leaving asks nothing. This device has no room for it, so leaving would lose it.
 */
async function draft(browser: Browser) {
  const opened = await open(browser, "import", "Add a statement", 1440, true);
  await opened.page.evaluate(() => {
    const local = localStorage.setItem.bind(localStorage);
    const session = sessionStorage.setItem.bind(sessionStorage);
    Storage.prototype.setItem = function (key, value) {
      if (key === "foliodash.typed-statement.v1") throw new DOMException("No room", "QuotaExceededError");
      (this === localStorage ? local : session)(key, value);
    };
  });
  await opened.page.getByRole("button", { name: "Enter values" }).click();
  await opened.page.getByRole("button", { name: "Continue", exact: true }).click();
  return { ...opened, field: opened.page.locator("main .manual-fund input[id$='-name']:visible") };
}

async function lockDuringWait(browser: Browser, where: string): Promise<void> {
  const { page, field, close } = await draft(browser);
  await field.waitFor();
  await field.focus();
  await page.evaluate(() => {
    window.location.hash = "expenses";
  });
  await field.pressSequentially("1");
  await page.getByText("not saved yet").first().waitFor();
  assert.equal(await selected(page), "#import", `${where}: a refused press leaves the shown page selected`);
  await close();
}

async function changeOfMindKeepsGuard(browser: Browser, where: string): Promise<void> {
  const { page, field, close } = await draft(browser);
  await field.fill("1");
  await page.evaluate(() => {
    window.location.hash = "expenses";
  });
  await page.getByRole("button", { name: "Leave without saving" }).waitFor();
  await page.evaluate(() => {
    const leave = [...document.querySelectorAll("button")].find((button) =>
      button.textContent.includes("Leave without saving"),
    );
    leave?.click();
    setTimeout(() => {
      document.querySelector<HTMLElement>('nav a[href="#import"]')?.click();
    }, 60);
  });
  await page.waitForTimeout(700);
  assert.equal(await field.inputValue(), "1", `${where}: the entry is still there after coming back`);
  await page.goBack();
  await page.getByRole("button", { name: "Leave without saving" }).waitFor();
  assert.equal(await field.inputValue(), "1", `${where}: Back does not drop the entry`);
  await close();
}

await Promise.all(
  engines.map(async ({ name, launch }) => {
    const browser = await launch();
    try {
      await changesWithoutGap(browser, 390, name);
      await changesWithoutGap(browser, 1440, name);
      await Promise.all([
        slowPageSaysSo(browser, name),
        lockDuringWait(browser, name),
        changeOfMindKeepsGuard(browser, name),
      ]);
    } finally {
      await browser.close();
    }
  }),
);
console.log(
  `Page loading audit passed in ${engines.map((engine) => engine.name).join(" and ")}: ${String(PAGES.length)} pages open with no empty frame, and a press that waits keeps unsaved entries.`,
);
process.exit(0);
