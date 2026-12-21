// Writes every popup of a screen as an editable SVG, so a redesign cannot forget the panels that open from a card's row.
// `npm run capture:popups [screen|all] [phone|desktop|all] [light|dark|all]` (default: portfolio phone dark) builds the app, opens
// the screen on the synthetic demo, finds each row that opens a panel (CardDialog), scrolls it into view at the device's
// own height, opens it and exports what a person sees: the page behind, the dimmed backdrop and the panel on top. Each
// goes to <SCREENS_OUT or dist/screens>/popups/<screen>-<device>-<theme>--<row>.svg with its screenshot and report, and is
// proved against that screenshot like capture:svg does.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { MOTION_SETTLED } from "../lib/demo-page.ts";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { exportShot, percent } from "./export-shot.ts";
import { buildApp, DEVICES, openScreen, prepareBrowser, SCREENS, THEMES } from "./screen-page.ts";

const OUTPUT = join(resolve(process.env["SCREENS_OUT"] ?? "dist/screens"), "popups");
const [screenName = "portfolio", deviceName = "phone", themeName = "dark"] = process.argv.slice(2);
const screens = screenName === "all" ? SCREENS : SCREENS.filter((entry) => entry.name === screenName);
const devices = deviceName === "all" ? DEVICES : DEVICES.filter((entry) => entry.name === deviceName);
const themes = themeName === "all" ? THEMES : THEMES.filter((entry) => entry === themeName);
if (screens.length === 0 || devices.length === 0 || themes.length === 0)
  throw new Error(
    `Usage: npm run capture:popups [all|${SCREENS.map((entry) => entry.name).join("|")}] [all|phone|desktop] [all|light|dark]`,
  );
const combinations = devices.flatMap((device) =>
  themes.flatMap((theme) => screens.map((screen) => ({ device, theme, screen }))),
);

/**
 * More than a page may differ: behind a panel the page shows through the top bar's blurred glass, which an SVG cannot
 * reproduce (it is counted in the report as "backdrop blur not drawn").
 */
const MAX_DIFFERING = 0.01;
const ROWS = ".card-dialog > button";
const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

buildApp();
mkdirSync(OUTPUT, { recursive: true });
const failures: string[] = [];
let written = 0;
await withLocalBrowser(
  async (browser) => {
    const { call, evaluate, waitFor } = browser;
    await prepareBrowser(browser);
    let load = 0;
    for (const { device, theme, screen } of combinations) {
      load += 1;
      await openScreen(browser, screen, device, theme, load);
      const labels = (await evaluate(
        `[...document.querySelectorAll(${JSON.stringify(ROWS)})].map((row) => row.textContent.trim())`,
      )) as string[];
      const used = new Map<string, number>();
      for (const [index, label] of labels.entries()) {
        // Each panel starts from a fresh page, so no panel inherits what the one before it left behind.
        load += 1;
        await openScreen(browser, screen, device, theme, load);
        await call("Emulation.setDeviceMetricsOverride", {
          width: device.width,
          height: device.height,
          deviceScaleFactor: device.scale,
          mobile: device.mobile,
        });
        await evaluate(
          `(() => { const row = document.querySelectorAll(${JSON.stringify(ROWS)})[${String(index)}]; row.scrollIntoView({ block: "center" }); row.click(); })()`,
        );
        await waitFor(async () => (await evaluate("!!document.querySelector('dialog:modal')")) === true, label);
        await waitFor(async () => (await evaluate(MOTION_SETTLED)) === true, `${label} settled`);
        // The file is named after the panel's heading, which says more than the row ("Chart details" is on two cards).
        const heading = String(
          await evaluate(
            `(() => { const panel = document.querySelector("dialog:modal"); return (document.getElementById(panel.getAttribute("aria-labelledby") ?? "") ?? panel.querySelector("h1, h2, h3"))?.textContent ?? ""; })()`,
          ),
        );
        const name = slug(heading === "" ? label : heading);
        used.set(name, (used.get(name) ?? 0) + 1);
        const count = used.get(name) ?? 1;
        const stem = `${screen.name}-${device.name}-${theme}--${name}${count > 1 ? `-${String(count)}` : ""}`;
        const view = (await evaluate("({ x: scrollX, y: scrollY, width: innerWidth, height: innerHeight })")) as {
          x: number;
          y: number;
          width: number;
          height: number;
        };
        const shot = await exportShot(browser, OUTPUT, stem, view);
        written += 1;
        const state = shot.differing > MAX_DIFFERING ? "DIFFERS" : "ok";
        console.log(`${stem}: ${percent(shot.differing)} differ (${state})`);
        if (shot.differing > MAX_DIFFERING) failures.push(`${stem} ${percent(shot.differing)}`);
      }
    }
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);
console.log(`${String(written)} popups written to ${OUTPUT}.`);
if (failures.length > 0)
  throw new Error(`More than ${percent(MAX_DIFFERING)} differs from the screenshot in: ${failures.join(", ")}.`);
