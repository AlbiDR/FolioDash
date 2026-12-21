// Turns a screen of the built app into an editable SVG and proves it against a screenshot of the same page.
// `npm run capture:svg [screen] [phone|desktop] [light|dark]` (default: portfolio phone dark) builds the app, opens the
// screen on the synthetic demo, writes the page as SVG shapes (scripts/docs/svg/export-page.ts) and then draws that SVG
// again and compares it pixel by pixel with the screenshot. It writes the .svg, the screenshot, a map of the differences
// (red) and the report to dist/screens (SCREENS_OUT), and fails when more of the picture differs than MAX_DIFFERING.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { buildApp, DEVICES, openScreen, prepareBrowser, SCREENS, screenshot, THEMES } from "./screen-page.ts";
import { comparePictures, type PictureComparison } from "./svg/compare-pictures.ts";
import { converterScript } from "./svg/bundle.ts";
import type { PageExport } from "./svg/export-page.ts";

const OUTPUT = resolve(process.env["SCREENS_OUT"] ?? "dist/screens");
/** Pixels that differ by more than this in any channel (of 255) count as different. */
const THRESHOLD = 24;
/** The share of the picture that may differ before the export is called wrong. */
const MAX_DIFFERING = 0.005;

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

let compared: PictureComparison | undefined;
let notes: PageExport["notes"] = {};
await withLocalBrowser(
  async (browser) => {
    await prepareBrowser(browser);
    const { opened } = await openScreen(browser, screen, device, theme, 0);
    console.log(`${String(opened)} collapsed sections opened.`);
    // The picture carries the app's own font, so it looks the same on a machine without it.
    const fontCss = String(
      await browser.evaluate(`(async () => {
        const bytes = new Uint8Array(await (await fetch("/fonts/inter-latin.woff2")).arrayBuffer());
        let text = ""; for (let i = 0; i < bytes.length; i += 8192) text += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return '@font-face{font-family:"Inter";src:url(data:font/woff2;base64,' + btoa(text) + ') format("woff2");font-weight:400 600;font-style:normal;size-adjust:97%}';
      })()`),
    );
    const png = await screenshot(browser);
    await browser.evaluate(await converterScript());
    const page = (await browser.evaluate(`__pageToSvg.exportPage(${JSON.stringify(fontCss)})`)) as PageExport;
    notes = page.notes;
    writeFileSync(join(OUTPUT, `${stem}.svg`), page.svg);
    writeFileSync(join(OUTPUT, `${stem}.png`), Buffer.from(png, "base64"));
    compared = (await browser.evaluateWith(comparePictures, page.svg, png, THRESHOLD)) as PictureComparison;
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);
const result = compared as PictureComparison | undefined;
if (result === undefined) throw new Error("The comparison did not run.");

writeFileSync(join(OUTPUT, `${stem}-differences.png`), Buffer.from(result.map.split(",")[1] ?? "", "base64"));
writeFileSync(join(OUTPUT, `${stem}-svg-drawn.png`), Buffer.from(result.drawn.split(",")[1] ?? "", "base64"));
const percent = (share: number): string => `${(share * 100).toFixed(2)}%`;
const report = {
  picture: `${String(result.width)}x${String(result.height)}px`,
  differing: percent(result.differing),
  strictDiffering: percent(result.strictDiffering),
  meanDifference: Number(result.meanDifference.toFixed(3)),
  worstBands: result.bands
    .map((share, index) => ({ rows: `${String(index * result.band)}-${String((index + 1) * result.band)}`, share }))
    .filter((entry) => entry.share > 0.02)
    .map((entry) => `${entry.rows}: ${percent(entry.share)}`),
  hotspots: result.hotspots.map((spot) => `x${String(spot.x)} y${String(spot.y)}: ${percent(spot.share)}`),
  notDrawn: notes,
};
writeFileSync(join(OUTPUT, `${stem}-report.json`), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify(report, null, 2));
if (result.differing > MAX_DIFFERING)
  throw new Error(
    `${percent(result.differing)} of ${stem} differs from the screenshot (limit ${percent(MAX_DIFFERING)}).`,
  );
console.log(`${stem}.svg matches its screenshot: ${percent(result.differing)} of pixels differ.`);
