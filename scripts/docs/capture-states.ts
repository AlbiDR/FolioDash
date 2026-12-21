// Writes the states of a screen that the plain capture does not show, as editable SVG, so a redesign cannot forget them.
// `npm run capture:states [screen|all] [phone|desktop|pair|all] [light|dark|pair|all]` (default: portfolio, phone and desktop side by side, dark; see capture-svg.ts for pair and all) builds the
// app and, for each screen, writes one SVG per state to <SCREENS_OUT or dist/screens>/states/ as
// <screen>-<device>-<theme>--<state>.svg, with its screenshot and report. The states are found, not listed:
//   - demo-<name>: each demo portfolio but the typical one (one fund, twelve funds, no statements yet and so on), left
//     out for a screen that reads the same on every one (Your data, Import and so on);
//   - amounts-hidden: the privacy toggle pressed, so every figure is hidden;
//   - select-<option>: each option of a selector that is not selected at first (a chart range, a day of the week, a
//     filter), pressed on its own from a fresh page.
// Every one is proved against its screenshot like capture:svg does.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { parseSelection, runGroups } from "./export-pair.ts";
import { MAX_DIFFERING, percent } from "./export-shot.ts";
import { buildApp, openScreen, prepareBrowser, settleScreen } from "./screen-page.ts";

const OUTPUT = join(resolve(process.env["SCREENS_OUT"] ?? "dist/screens"), "states");
const selection = parseSelection("capture:states", process.argv.slice(2));

/** The demo portfolios the app offers besides the typical one (src/interfaces/web/app/demo/demo-portfolio.ts). */
const VARIANTS = ["single", "many", "different", "long", "frequent", "empty"];
const SELECTORS =
  '[aria-pressed="false"]:not(.theme-half):not(.privacy-toggle):not([disabled]):not([aria-disabled="true"])';
const slug = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 16)
    .replace(/-$/, "");

interface State {
  readonly name: string;
  readonly variant: string;
  /** Browser code that puts the page into the state, or none for a state the demo portfolio alone makes. */
  readonly action?: string;
}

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
      capture: async ({ screen, device, theme, shoot }) => {
        load += 1;
        await openScreen(browser, screen, device, theme, load);
        const options = (await browser.evaluate(
          `[...document.querySelectorAll(${JSON.stringify(SELECTORS)})].map((button) => (button.getAttribute("aria-label") ?? button.textContent ?? "").trim())`,
        )) as string[];
        const taken = new Map<string, number>();
        const states: State[] = [
          // A fund page is reached through the first fund, so the demo with no funds has none to show.
          ...VARIANTS.filter((variant) => !(screen.fund === true && variant === "empty")).map((variant) => ({
            name: `demo-${variant}`,
            variant,
          })),
          {
            name: "amounts-hidden",
            variant: "typical",
            action: `document.querySelector(".privacy-toggle")?.click()`,
          },
          ...options.map((label, index) => {
            const base = `select-${slug(label)}`;
            taken.set(base, (taken.get(base) ?? 0) + 1);
            const count = taken.get(base) ?? 1;
            return {
              name: count > 1 ? `${base}-${String(count)}` : base,
              variant: "typical",
              action: `document.querySelectorAll(${JSON.stringify(SELECTORS)})[${String(index)}]?.click()`,
            };
          }),
        ];
        const text = async (): Promise<string> =>
          String(await browser.evaluate("document.querySelector('#main-content')?.innerText ?? ''"));
        const typical = await text();
        for (const state of states) {
          load += 1;
          await openScreen(browser, screen, device, theme, load, state.variant);
          if (state.name.startsWith("demo-") && (await text()) === typical) continue;
          if (state.action !== undefined) {
            await browser.evaluate(state.action);
            await settleScreen(browser, device);
          }
          await shoot(state.name);
        }
      },
    });
  },
  Number(process.env["FOLIODASH_AUDIT_PORT"] ?? 4198),
);
console.log(`${String(result.written)} states written to ${OUTPUT}.`);
if (result.failures.length > 0)
  throw new Error(`More than ${percent(MAX_DIFFERING)} differs from the screenshot in: ${result.failures.join(", ")}.`);
