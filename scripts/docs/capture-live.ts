// Photographs the built app for the design file, where each proposal stands beside what the app shows today.
// `npm run capture:live` builds the app, opens every screen on the synthetic demo at phone and desktop width in light and
// dark, and writes PNGs at twice their size to design/build/live (LIVE_OUT). The sidebar, the header and the phone's bottom
// bar have pages of their own in the design file, so each is photographed apart and left out of the screens. They are
// photographs and not redrawn shapes, because a redrawing loses what it cannot draw: a tick box, the words in a list field.
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { type LocalBrowser, withLocalBrowser } from "../lib/local-browser.ts";
import { eachPopup } from "./popups.ts";
import {
  buildApp,
  type Device,
  DEVICES,
  openScreen,
  prepareBrowser,
  SCREENS,
  type Screen,
  type Theme,
  THEMES,
} from "./screen-page.ts";

const OUTPUT = resolve(process.env["LIVE_OUT"] ?? "design/build/live");
const FIRST_PORT = Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4210);
const SCALE = 2;
/** What a bar's own picture shows around it: its shadow, and the page it floats on. */
const AROUND = 16;
const SHADOW = 8;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Where the bars and the first thing under the header are, in page coordinates. */
const BOXES = `(() => {
  const box = (element) => { const r = element.getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; };
  const wide = [...document.querySelectorAll(".presence, .presence *")].map(box).filter((b) => b.width > 300 && b.height > 0);
  return { header: box(document.querySelector(".topbar")), navigation: box(document.querySelector(".main-nav")), top: Math.min(...wide.map((b) => b.y)) };
})()`;

/** Every picture written, by its path in OUTPUT, with its size in the app's own pixels. */
const pictures: Record<string, { readonly width: number; readonly height: number }> = {};

async function photograph(browser: LocalBrowser, path: string, box: Box): Promise<void> {
  const shot = await browser.call("Page.captureScreenshot", {
    format: "png",
    fromSurface: true,
    clip: { ...box, scale: 1 },
  });
  if (typeof shot["data"] !== "string") throw new Error("Chrome returned no screenshot.");
  mkdirSync(dirname(join(OUTPUT, path)), { recursive: true });
  writeFileSync(join(OUTPUT, path), Buffer.from(shot["data"], "base64"));
  pictures[path] = { width: box.width, height: box.height };
}

async function photographScreen(
  browser: LocalBrowser,
  screen: Screen,
  device: Device,
  theme: Theme,
  load: number,
): Promise<void> {
  const { height } = await openScreen(browser, screen, device, theme, load);
  const { header, navigation, top } = (await browser.evaluate(BOXES)) as {
    header: Box;
    navigation: Box;
    top: number;
  };
  const stem = `${screen.name}/${device.name}-${theme}`;
  const phone = device.name === "phone";
  await photograph(
    browser,
    `${stem}-header.png`,
    phone
      ? { ...header, height: header.height + SHADOW }
      : {
          x: header.x - AROUND,
          y: header.y - AROUND,
          width: header.width + 2 * AROUND,
          height: header.height + 2 * AROUND,
        },
  );
  await photograph(
    browser,
    `${stem}-navigation.png`,
    phone ? navigation : { x: 0, y: 0, width: navigation.x + navigation.width + AROUND, height },
  );
  await browser.evaluate(
    `(() => { const sheet = new CSSStyleSheet(); sheet.replaceSync(".topbar, .main-nav { visibility: hidden !important }"); document.adoptedStyleSheets.push(sheet); })()`,
  );
  const start = Math.round(top) - AROUND;
  await photograph(browser, `${stem}.png`, {
    x: phone ? 0 : header.x - AROUND,
    y: start,
    width: phone ? device.width : header.width + 2 * AROUND,
    height: (phone ? navigation.y : height) - start,
  });
}

buildApp();
rmSync(OUTPUT, { recursive: true, force: true });
mkdirSync(OUTPUT, { recursive: true });

// Each device and theme has its own server and Chrome, so the four run at the same time.
const lanes = DEVICES.flatMap((device) => THEMES.map((theme) => ({ device: { ...device, scale: SCALE }, theme })));
await Promise.all(
  lanes.map(({ device, theme }, lane) =>
    withLocalBrowser(async (browser) => {
      await prepareBrowser(browser);
      let load = 0;
      for (const screen of SCREENS) {
        await photographScreen(browser, screen, device, theme, (load += 1));
        // The design file shows popups in light only.
        if (theme !== "light") continue;
        await eachPopup(
          browser,
          screen,
          device,
          theme,
          () => (load += 1),
          async ({ name, view }) => {
            // The window is wider than the page by the strip kept free for a scroll bar.
            const width = Number(await browser.evaluate("document.documentElement.clientWidth"));
            await photograph(browser, `${screen.name}/${device.name}-${theme}-popup-${name}.png`, { ...view, width });
          },
        );
      }
      console.log(`Photographed ${device.name}, ${theme}.`);
    }, FIRST_PORT + lane),
  ),
);

// The build compares this with the app it is run on, so old pictures are noticed.
const app = execFileSync("git", ["rev-parse", "HEAD:src"], {
  encoding: "utf8",
}).trim();
const sorted = Object.fromEntries(Object.entries(pictures).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(join(OUTPUT, "live.json"), `${JSON.stringify({ app, scale: SCALE, pictures: sorted }, null, 1)}\n`);
console.log(`${String(Object.keys(pictures).length)} pictures in ${OUTPUT}.`);
