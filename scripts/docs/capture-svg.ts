// Turns screens of the built app into editable SVGs and proves each against a screenshot of the same page.
// `npm run capture:svg [screen|all] [phone|desktop|all] [light|dark|all]` (default: portfolio phone dark) builds the app,
// opens each screen on the synthetic demo with every collapsed section open, writes the page as SVG shapes
// (scripts/docs/svg/export-page.ts) and then draws that SVG again and compares it pixel by pixel with the screenshot
// (export-shot.ts). It writes the .svg, the screenshot, a map of the differences (red) and the report to dist/screens
// (SCREENS_OUT), carries on past a screen that differs too much, and fails at the end naming each one. Popups:
// capture-popups.ts.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { exportShot, MAX_DIFFERING, percent } from "./export-shot.ts";
import { buildApp, DEVICES, openScreen, prepareBrowser, SCREENS, THEMES } from "./screen-page.ts";

const OUTPUT = resolve(process.env["SCREENS_OUT"] ?? "dist/screens");

const [screenName = "portfolio", deviceName = "phone", themeName = "dark"] = process.argv.slice(2);
const screens = screenName === "all" ? SCREENS : SCREENS.filter((entry) => entry.name === screenName);
const devices = deviceName === "all" ? DEVICES : DEVICES.filter((entry) => entry.name === deviceName);
const themes = themeName === "all" ? THEMES : THEMES.filter((entry) => entry === themeName);
if (screens.length === 0 || devices.length === 0 || themes.length === 0)
  throw new Error(
    `Usage: npm run capture:svg [all|${SCREENS.map((entry) => entry.name).join("|")}] [all|phone|desktop] [all|light|dark]`,
  );

buildApp();
mkdirSync(OUTPUT, { recursive: true });

const failures: string[] = [];
let load = 0;
await withLocalBrowser(
  async (browser) => {
    await prepareBrowser(browser);
    for (const device of devices) {
      for (const theme of themes) {
        for (const screen of screens) {
          const stem = `${screen.name}-${device.name}-${theme}`;
          load += 1;
          const { opened } = await openScreen(browser, screen, device, theme, load);
          const shot = await exportShot(browser, OUTPUT, stem);
          const state = shot.differing > MAX_DIFFERING ? "DIFFERS" : "ok";
          console.log(`${stem}: ${percent(shot.differing)} differ, ${String(opened)} sections opened (${state})`);
          if (shot.differing > MAX_DIFFERING) failures.push(`${stem} ${percent(shot.differing)}`);
        }
      }
    }
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);
if (failures.length > 0)
  throw new Error(`More than ${percent(MAX_DIFFERING)} differs from the screenshot in: ${failures.join(", ")}.`);
console.log(`${String(load)} SVGs written to ${OUTPUT}, each within ${percent(MAX_DIFFERING)} of its screenshot.`);
