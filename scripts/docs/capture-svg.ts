// Turns a screen of the built app into an editable SVG and proves it against a screenshot of the same page.
// `npm run capture:svg [screen] [phone|desktop] [light|dark]` (default: portfolio phone dark) builds the app, opens the
// screen on the synthetic demo with every collapsed section open, writes the page as SVG shapes
// (scripts/docs/svg/export-page.ts) and then draws that SVG again and compares it pixel by pixel with the screenshot
// (export-shot.ts). It writes the .svg, the screenshot, a map of the differences (red) and the report to dist/screens
// (SCREENS_OUT), and fails when more of the picture differs than MAX_DIFFERING. Popups: capture-popups.ts.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { exportShot, MAX_DIFFERING, percent, type ShotResult } from "./export-shot.ts";
import { buildApp, DEVICES, openScreen, prepareBrowser, SCREENS, THEMES } from "./screen-page.ts";

const OUTPUT = resolve(process.env["SCREENS_OUT"] ?? "dist/screens");

const [screenName = "portfolio", deviceName = "phone", themeName = "dark"] = process.argv.slice(2);
const screen = SCREENS.find((entry) => entry.name === screenName);
const device = DEVICES.find((entry) => entry.name === deviceName);
const theme = THEMES.find((entry) => entry === themeName);
if (screen === undefined || device === undefined || theme === undefined)
  throw new Error(
    `Usage: npm run capture:svg [${SCREENS.map((entry) => entry.name).join("|")}] [phone|desktop] [light|dark]`,
  );

buildApp();
mkdirSync(OUTPUT, { recursive: true });
const stem = `${screen.name}-${device.name}-${theme}`;

let shot: ShotResult | undefined;
await withLocalBrowser(
  async (browser) => {
    await prepareBrowser(browser);
    const { opened } = await openScreen(browser, screen, device, theme, 0);
    console.log(`${String(opened)} collapsed sections opened.`);
    shot = await exportShot(browser, OUTPUT, stem);
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);
if (shot === undefined) throw new Error("The comparison did not run.");
console.log(JSON.stringify(shot.report, null, 2));
if (shot.differing > MAX_DIFFERING)
  throw new Error(
    `${percent(shot.differing)} of ${stem} differs from the screenshot (limit ${percent(MAX_DIFFERING)}).`,
  );
console.log(`${stem}.svg matches its screenshot: ${percent(shot.differing)} of pixels differ.`);
