// Temporary: opens Portfolio again and again in WebKit until it once does not appear, and says what it shows then.
//   npm run audit:page-arrival [-- minutes]
import process from "node:process";
import { type Page, webkit } from "playwright";
import { DEMO_START, SCREEN_HEADINGS, screenArrived } from "../../lib/demo-page.ts";
import { shownInstead } from "../../lib/audit-timing.ts";
import { takeCores } from "../../lib/machine/cpu-budget.ts";
import { serveStaticSite } from "../../lib/static-site.ts";

const until = Date.now() + Number(process.argv[2] ?? 7) * 60_000;
/** Far longer than a page needs, and short enough to go on looking. */
const LONGEST = 12_000;
const WIDTHS = [1440, 1023, 390, 768, 1024, 320, 1280, 433];
const ROUTES = ["months", "expenses", "activity", "connection"];

await takeCores({ most: 4, least: 3 });
const site = await serveStaticSite("dist/web");
const browser = await webkit.launch();
const missing: string[] = [];
const count = { opened: 0, changed: 0, slowest: 0 };

async function arrives(page: Page, url: string, route: string, where: string): Promise<boolean> {
  const from = Date.now();
  const condition = screenArrived(url, SCREEN_HEADINGS[route] ?? null);
  while (Date.now() - from < LONGEST) {
    if ((await page.evaluate<unknown>(condition).catch(() => false)) === true) {
      count.slowest = Math.max(count.slowest, Date.now() - from);
      return true;
    }
    await page.waitForTimeout(20);
  }
  const found = `${where}: ${await shownInstead(page)}`;
  missing.push(found);
  console.log(`MISSING ${found}`);
  return false;
}

async function newPage(width: number, dark: boolean, demo: boolean): Promise<Page> {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    colorScheme: dark ? "dark" : "light",
    serviceWorkers: "block",
  });
  await context.route("**/*", (route) => (site.owns(route.request().url()) ? route.continue() : route.abort()));
  if (demo) await context.addInitScript(DEMO_START);
  const page = await context.newPage();
  page.on("pageerror", (error) => {
    if (!error.message.includes("ResizeObserver")) console.log(`ERROR ${error.message} ${error.stack ?? ""}`);
  });
  return page;
}

/** Eight pages at once, as the page loading audit opens them. */
async function opens(): Promise<void> {
  for (let round = 0; Date.now() < until && missing.length < 5; round += 1)
    await Promise.all(
      WIDTHS.map(async (width, index) => {
        const page = await newPage(width, (round + index) % 2 === 0, true);
        const url = `${site.origin}/?demo=typical#overview`;
        await page.goto(url);
        await arrives(page, url, "overview", `opened at ${String(width)}px`);
        count.opened += 1;
        await page.context().close();
      }),
    );
}

/** One page that goes away from Portfolio and back at every width, as the page overflow audit does. */
async function changes(dark: boolean): Promise<void> {
  const page = await newPage(1440, dark, false);
  await page.goto(`${site.origin}/#overview`);
  await page.waitForTimeout(2000);
  for (let round = 0; Date.now() < until && missing.length < 5; round += 1) {
    const width = WIDTHS[round % WIDTHS.length] ?? 1440;
    const away = ROUTES[round % ROUTES.length] ?? "months";
    await page.setViewportSize({ width, height: 900 });
    for (const route of [away, "overview"]) {
      await page.evaluate(`location.hash = ${JSON.stringify(route)}`);
      await arrives(page, `${site.origin}/#${route}`, route, `${route} at ${String(width)}px, change ${String(round)}`);
      count.changed += 1;
    }
  }
}

await Promise.all([opens(), changes(true), changes(false)]);
await browser.close();
site.close();
console.log(`Page arrival: ${JSON.stringify(count)}, missing ${String(missing.length)}.`);
if (missing.length > 0) process.exitCode = 1;
