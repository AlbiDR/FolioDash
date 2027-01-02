// What `capture:screens` and `capture:svg` share: the screens, the two device sizes, and how a screen is opened on the
// synthetic demo and settled so that whatever is read from the page (a screenshot, an SVG) is the finished picture.
import { execFileSync } from "node:child_process";
import process from "node:process";
import { WAIT, untilWhole } from "../lib/audit-timing.ts";
import { DEMO_REPORT, DEMO_START, MOTION_SETTLED, SCREEN_HEADINGS, screenArrived } from "../lib/demo-page.ts";
import type { LocalBrowser } from "../lib/local-browser.ts";

export interface Device {
  readonly name: "phone" | "desktop";
  readonly width: number;
  readonly height: number;
  readonly scale: number;
  readonly mobile: boolean;
}

export type Theme = "light" | "dark";

export const DEVICES: readonly Device[] = [
  { name: "phone", width: 390, height: 844, scale: 2, mobile: true },
  { name: "desktop", width: 1440, height: 900, scale: 1, mobile: false },
];
export const THEMES: readonly Theme[] = ["light", "dark"];
/** Chrome cannot paint a texture taller than this. A taller page is cut here and said so. */
export const MAX_HEIGHT = 16_000;

export interface Screen {
  readonly name: string;
  readonly hash: string;
  /** Exact page heading once the screen is ready; a fund page has none of its own. */
  readonly heading: string | null;
  readonly fund?: boolean;
}

/** Screens in the order of the app's navigation. A fund page has no address of its own: it opens from the first fund link. */
export const SCREENS: readonly Screen[] = [
  { name: "portfolio", hash: "#overview", heading: SCREEN_HEADINGS["overview"] ?? null },
  { name: "fund", hash: "#overview", heading: null, fund: true },
  { name: "reports", hash: "#reports", heading: SCREEN_HEADINGS["reports"] ?? null },
  { name: "report", hash: `#${DEMO_REPORT}`, heading: SCREEN_HEADINGS[DEMO_REPORT] ?? null },
  { name: "checkpoints", hash: "#checkpoints", heading: SCREEN_HEADINGS["checkpoints"] ?? null },
  { name: "expenses", hash: "#expenses", heading: SCREEN_HEADINGS["expenses"] ?? null },
  { name: "activity", hash: "#activity", heading: SCREEN_HEADINGS["activity"] ?? null },
  { name: "import", hash: "#import", heading: SCREEN_HEADINGS["import"] ?? null },
  { name: "import-history", hash: "#history", heading: SCREEN_HEADINGS["history"] ?? null },
  { name: "your-data", hash: "#connection", heading: SCREEN_HEADINGS["connection"] ?? null },
];

/** Builds the app, so a picture can never show an older UI than the working tree. */
export function buildApp(): void {
  // Set while working on a script that reads the page: the build in dist/web is reused as it is.
  if (process.env["SCREENS_SKIP_BUILD"] === "1") return;
  console.log("Building the app, so the pictures show the current UI.");
  execFileSync("npm", ["run", "build", "--silent"], { stdio: "inherit" });
}

/** Installs the demo's starting state (amounts shown, a synthetic client ID, a frozen clock) for every page load. */
export async function prepareBrowser(browser: LocalBrowser): Promise<void> {
  await browser.call("Page.enable");
  await browser.call("Page.addScriptToEvaluateOnNewDocument", { source: DEMO_START });
}

/**
 * Opens every collapsed section (`<details>`) on the page, so a picture always shows what is inside them and a
 * redesign cannot forget a section nobody expanded. Sections whose content is built only when opened reveal further
 * ones, so it repeats until none is left closed. Returns how many it opened.
 */
async function openSections(evaluate: LocalBrowser["evaluate"]): Promise<number> {
  let opened = 0;
  for (let round = 0; round < 5; round += 1) {
    const now = Number(
      await evaluate(
        `(() => { const closed = [...document.querySelectorAll("details:not([open])")]; for (const one of closed) one.open = true; return closed.length; })()`,
      ),
    );
    if (now === 0) break;
    opened += now;
    await new Promise((done) => setTimeout(done, WAIT.reflow));
  }
  return opened;
}

/**
 * Waits until the page in the browser is idle, opens its collapsed sections and lays it out at its full height, so a
 * fixed sidebar and the top bar fill the picture. Returns the page height drawn, the height it asked for (they differ
 * when the page is cut at MAX_HEIGHT) and how many sections it opened.
 */
export async function settleScreen(
  { call, evaluate, waitFor }: LocalBrowser,
  device: Device,
): Promise<{ readonly height: number; readonly content: number; readonly opened: number }> {
  // What lies below the first screen is drawn a moment later, also after a press on a selector.
  await untilWhole(evaluate);
  const opened = await openSections(evaluate);
  await evaluate("document.fonts.ready");
  await waitFor(async () => (await evaluate(MOTION_SETTLED)) === true, "an idle page");
  const measure = async (): Promise<number> =>
    Number(await evaluate("Math.ceil(document.documentElement.scrollHeight)"));
  // A long list guesses its height until it is on screen (content-visibility), so the page is measured again at its new
  // height until it no longer grows.
  let content = await measure();
  let height = 0;
  while (height < Math.min(Math.max(content, device.height), MAX_HEIGHT)) {
    height = Math.min(Math.max(content, device.height), MAX_HEIGHT);
    await call("Emulation.setDeviceMetricsOverride", {
      width: device.width,
      height,
      deviceScaleFactor: device.scale,
      mobile: device.mobile,
    });
    await new Promise((done) => setTimeout(done, WAIT.reflow));
    content = await measure();
  }
  await evaluate("window.scrollTo(0,0)");
  return { height, content, opened };
}

/**
 * Opens `screen` in `theme` at the device's width on the demo portfolio `variant` and settles it (settleScreen).
 * `load` is a number that makes this page load differ from the last one.
 */
export async function openScreen(
  browser: LocalBrowser,
  screen: Screen,
  device: Device,
  theme: Theme,
  load: number,
  variant = "typical",
): Promise<{ readonly height: number; readonly content: number; readonly opened: number }> {
  const { call, evaluate, waitFor, origin } = browser;
  await call("Emulation.setEmulatedMedia", {
    features: [
      { name: "prefers-color-scheme", value: theme },
      { name: "prefers-reduced-motion", value: "reduce" },
    ],
  });
  await call("Emulation.setDeviceMetricsOverride", {
    width: device.width,
    height: device.height,
    deviceScaleFactor: device.scale,
    mobile: device.mobile,
  });
  // A new query on every load, so a move between two screens is a real page load and the demo starts afresh.
  const url = `${origin}/?demo=${variant}&shot=${String(load)}${screen.hash}`;
  await call("Page.navigate", { url });
  await waitFor(
    async () => (await evaluate(screenArrived(url, screen.fund === true ? undefined : screen.heading))) === true,
    `${screen.name} (${device.name}, ${theme}, ${variant})`,
  );
  if (screen.fund === true) {
    // A fund page is reached the way a person reaches it: through the first fund the demo lists.
    await evaluate("document.querySelector('a[href^=\"#fund/\"]')?.click()");
    await waitFor(
      async () =>
        (await evaluate("location.hash.startsWith('#fund/') && !!document.querySelector('#fund-chart-title')")) ===
        true,
      "the fund page",
    );
  }
  return settleScreen(browser, device);
}

/** The page as it is now, as PNG bytes in base64. */
export async function screenshot(browser: LocalBrowser): Promise<string> {
  const shot = await browser.call("Page.captureScreenshot", { format: "png", fromSurface: true });
  if (typeof shot["data"] !== "string") throw new Error("Chrome returned no screenshot.");
  return shot["data"];
}
