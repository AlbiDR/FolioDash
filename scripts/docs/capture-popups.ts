// Writes every popup of a screen as its own editable SVG, page behind it included (capture:svg puts the panels in the
// screen's file instead; this is for a screen whose popups are kept apart, or a popup seen in its page).
// `npm run capture:popups [screen|all] [phone|desktop|pair|all] [light|dark|pair|all]` (default: portfolio, phone and desktop side by side, dark; see capture-svg.ts for pair and all) builds the app, opens
// the screen on the synthetic demo, finds each row that opens a panel (CardDialog), scrolls it into view at the device's
// own height, opens it and exports what a person sees: the page behind, the dimmed backdrop and the panel on top. Each
// goes to <SCREENS_OUT or dist/screens>/popups/<screen>-<device>-<theme>--<row>.svg with its screenshot and report, and is
// proved against that screenshot like capture:svg does.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { parseSelection, runGroups } from "./export-pair.ts";
import { percent } from "./export-shot.ts";
import { eachPopup } from "./popups.ts";
import { buildApp, prepareBrowser } from "./screen-page.ts";

const OUTPUT = join(resolve(process.env["SCREENS_OUT"] ?? "dist/screens"), "popups");
const selection = parseSelection("capture:popups", process.argv.slice(2));

/**
 * More than a page may differ: behind a panel the page shows through the top bar's blurred glass, which an SVG cannot
 * reproduce (it is counted in the report as "backdrop blur not drawn").
 */
const MAX_DIFFERING = 0.01;

buildApp();
mkdirSync(OUTPUT, { recursive: true });
let load = 0;
const nextLoad = (): number => {
  load += 1;
  return load;
};
let result: Awaited<ReturnType<typeof runGroups>> = { written: 0, failures: [] };
await withLocalBrowser(
  async (browser) => {
    await prepareBrowser(browser);
    result = await runGroups(browser, {
      output: OUTPUT,
      selection,
      limit: MAX_DIFFERING,
      capture: async ({ screen, device, theme, shoot }) => {
        await eachPopup(browser, screen, device, theme, nextLoad, async (popup) => {
          await shoot(popup.name, popup.view);
        });
      },
    });
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);
console.log(`${String(result.written)} popups written to ${OUTPUT}.`);
if (result.failures.length > 0)
  throw new Error(`More than ${percent(MAX_DIFFERING)} differs from the screenshot in: ${result.failures.join(", ")}.`);
