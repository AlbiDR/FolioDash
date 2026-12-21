// Turns screens of the built app into editable SVGs and proves each against a screenshot of the same page.
// `npm run capture:svg [screen|all] [phone|desktop|pair|all] [light|dark|pair|all]` (default: portfolio, phone and
// desktop side by side, dark) builds the app, opens each screen on the synthetic demo with every collapsed section open,
// writes the page as SVG shapes (scripts/docs/svg/export-page.ts) and then draws that SVG again and compares it pixel by
// pixel with the screenshot (export-shot.ts). `pair` puts the devices (or themes) of a screen in one file, side by side
// (export-pair.ts); `all` writes each on its own. It writes to dist/screens (SCREENS_OUT), carries on past a screen that
// differs too much, and fails at the end naming each one. Popups: capture-popups.ts. Other states: capture-states.ts.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { runGroups, parseSelection } from "./export-pair.ts";
import { MAX_DIFFERING, percent } from "./export-shot.ts";
import { eachPopup } from "./popups.ts";
import { buildApp, openScreen, prepareBrowser } from "./screen-page.ts";

const OUTPUT = resolve(process.env["SCREENS_OUT"] ?? "dist/screens");
const [, , , popupMode = "auto"] = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
if (!["auto", "popups", "plain"].includes(popupMode))
  throw new Error("The fourth argument is auto (popups in the file, except where kept apart), popups or plain.");
const selection = parseSelection("capture:svg", process.argv.slice(2));
/** Screens whose popups stay in files of their own: their pages are already large (Month by month has some 20,000 layers). */
const POPUPS_APART = new Set(["month-by-month"]);

buildApp();
mkdirSync(OUTPUT, { recursive: true });

let load = 0;
let result: Awaited<ReturnType<typeof runGroups>> = { written: 0, failures: [] };
await withLocalBrowser(
  async (browser) => {
    await prepareBrowser(browser);
    result = await runGroups(browser, {
      output: OUTPUT,
      selection,
      limit: MAX_DIFFERING,
      withPopups: popupMode !== "plain",
      capture: async ({ screen, device, theme, shoot, attach }) => {
        load += 1;
        await openScreen(browser, screen, device, theme, load);
        await shoot("");
        if (popupMode === "plain" || (popupMode === "auto" && POPUPS_APART.has(screen.name))) return;
        await eachPopup(browser, screen, device, theme, () => (load += 1), attach);
      },
    });
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);
if (result.failures.length > 0)
  throw new Error(`More than ${percent(MAX_DIFFERING)} differs from the screenshot in: ${result.failures.join(", ")}.`);
console.log(
  `${String(result.written)} SVGs written to ${OUTPUT}, each panel within ${percent(MAX_DIFFERING)} of its screenshot.`,
);
