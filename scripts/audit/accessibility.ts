// Accessibility audit: axe-core run in the real renderer, on every screen of the signed-out synthetic demo, at a
// desktop and a phone width, in the light and the dark scheme. There is no record of exceptions: any violation fails.
// axe cannot tell the contrast of words over a gradient or over surfaces it cannot follow, and reports them apart from
// its failures. Those words are measured here against the worst color behind them (contrast/measure-words.ts), and a
// word that cannot be measured fails too, so nothing is left out in silence. Measuring no word of the value card, which
// stands on a gradient, is a failure as well (contrast/value-card.ts).
// Automated rules find about a third of real accessibility problems; a pass is not a conformance claim.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { untilSettled, VISIT_SETTLE_CAP } from "../lib/audit-timing.ts";
import { withLocalBrowser } from "../lib/local-browser.ts";
import { pageScript } from "../lib/page-script.ts";
import type { WordReport } from "./contrast/measure-words.ts";
import { valueCardFault } from "./contrast/value-card.ts";
import { DEMO_REPORT } from "../lib/demo-page.ts";
import { createSteps } from "./interactions/browser-steps.ts";

const ROUTES = [
  "overview",
  "reports",
  DEMO_REPORT,
  "checkpoints",
  "expenses",
  "activity",
  "import",
  "history",
  "connection",
] as const;
const VIEWPORTS = [
  { name: "desktop", width: 1440 },
  { name: "phone", width: 390 },
] as const;
const SCHEMES = ["light", "dark"] as const;
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

interface Violation {
  readonly id: string;
  readonly impact: string | null;
  readonly help: string;
  readonly nodes: readonly { readonly target: readonly unknown[]; readonly summary: string }[];
}

const axeSource = readFileSync("node_modules/axe-core/axe.min.js", "utf8");
// The selector is a fixed literal written straight into the page script, so no value is escaped or interpolated into code.
const WEEK_ROW_COUNT = `document.querySelectorAll(".expense-week-list button").length`;
/** Presses one week row once it is enabled and reports whether it is now the selected day. */
function selectWeekRow(index: number): string {
  return `(()=>{const b=document.querySelectorAll(".expense-week-list button")[${String(Math.trunc(index))}];if(!b||b.disabled)return false;if(b.getAttribute("aria-pressed")!=="true")b.click();return b.getAttribute("aria-pressed")==="true"})()`;
}
const wordsScript = await pageScript(new URL("./contrast/measure-words.ts", import.meta.url), "__contrast");
let screens = 0;
let measuredWords = 0;
let valueCardWords = 0;
let closest: { readonly margin: number; readonly note: string } | null = null;
/** Every pair of colors measured, once, with a word that shows it: the margins a change of look has to work with. */
const pairs = new Map<string, { ratio: number; needed: number; example: string }>();
const found = new Map<string, { help: string; impact: string; nodes: number; elements: string[] }>();

await withLocalBrowser(async (browser) => {
  const { call, evaluate } = browser;
  await call("DOM.enable");
  const steps = createSteps(browser);
  for (const route of ROUTES) {
    for (const viewport of VIEWPORTS) {
      await steps.visit(route, viewport.width);
      await steps.openDetails();
      // Expenses opens on today, so which week row is selected depends on the calendar: none at a weekend, a
      // different one each weekday. Selecting every row in turn audits each day state on the selected background
      // whatever the date of the run, so a weekend pass can no longer hide a weekday failure.
      const selections =
        route === "expenses"
          ? Array.from({ length: Number(await evaluate(WEEK_ROW_COUNT)) }, (_, index) => index)
          : [undefined];
      if (route === "expenses" && selections.length === 0) throw new Error("Expenses: no week rows to select.");
      for (const selection of selections) {
        if (selection !== undefined) {
          await browser.waitFor(
            async () => (await evaluate(selectWeekRow(selection))) === true,
            `expenses: select week row ${String(selection + 1)}`,
          );
          // Another day fades its amounts in. Their contrast is judged once they are fully drawn.
          await untilSettled(evaluate, VISIT_SETTLE_CAP);
        }
        const screen = `${route} ${viewport.name}${selection === undefined ? "" : ` day ${String(selection + 1)}`}`;
        for (const scheme of SCHEMES) {
          await call("Emulation.setEmulatedMedia", {
            features: [
              { name: "prefers-color-scheme", value: scheme },
              { name: "prefers-reduced-motion", value: "reduce" },
            ],
          });
          screens++;
          // Navigation replaces the page, so axe is injected again on each screen.
          await evaluate(`${axeSource};true`);
          const violations = (await evaluate(
            `axe.run(document,{runOnly:{type:"tag",values:${JSON.stringify(TAGS)}}}).then(r=>JSON.stringify(r.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.map(n=>({target:n.target,summary:(n.failureSummary||"").replace(/\\s+/g," ").trim()}))}))))`,
          )) as string;
          for (const violation of JSON.parse(violations) as Violation[]) {
            found.set(`${violation.id} ${screen} ${scheme}`, {
              help: violation.help,
              impact: violation.impact ?? "unknown",
              nodes: violation.nodes.length,
              // The selector and axe's own explanation (for contrast: the colours and ratio) make a CI failure
              // diagnosable from the log alone.
              elements: violation.nodes.map((node) => `${node.target.map(String).join(" ")}: ${node.summary}`),
            });
          }
          const { words, valueCards } = (await evaluate(
            `${wordsScript};__contrast.measureUndecidedWords()`,
          )) as WordReport;
          measuredWords += words.length;
          valueCardWords += valueCards.measured;
          const unmeasured = valueCardFault(route, valueCards);
          if (unmeasured !== null)
            found.set(`value-card-not-measured ${screen} ${scheme}`, {
              help: "The words on the value card must be measured, or a pass says nothing about them",
              impact: "serious",
              nodes: valueCards.cards,
              elements: [unmeasured],
            });
          const tooLow: string[] = [];
          for (const { target, text, reason, needed, ratio, note } of words) {
            const example = `${target} "${text}" (${reason})`;
            if (ratio === null) tooLow.push(`${example}: cannot be measured, ${note}`);
            else if (ratio < needed)
              tooLow.push(`${example}: contrast ${ratio.toFixed(2)}, ${note}, ${String(needed)} needed`);
            if (ratio === null) continue;
            if (closest === null || ratio / needed < closest.margin)
              closest = { margin: ratio / needed, note: `${ratio.toFixed(2)} of ${String(needed)}, ${note}` };
            if (!pairs.has(`${scheme} ${note}`))
              pairs.set(`${scheme} ${note}`, { ratio: Number(ratio.toFixed(2)), needed, example });
          }
          if (tooLow.length > 0)
            found.set(`contrast-axe-cannot-tell ${screen} ${scheme}`, {
              help: "Words must reach their contrast against the worst color behind them",
              impact: "serious",
              nodes: tooLow.length,
              elements: tooLow,
            });
        }
      }
    }
  }
});

const output = resolve("dist/accessibility-audit");
mkdirSync(output, { recursive: true });
writeFileSync(
  resolve(output, "report.json"),
  `${JSON.stringify(
    {
      screens,
      violations: Object.fromEntries(found),
      measuredWords,
      valueCardWords,
      measuredPairs: Object.fromEntries([...pairs].sort(([, a], [, b]) => a.ratio / a.needed - b.ratio / b.needed)),
      limits: [
        "Synthetic local Chromium only",
        "Automated rules only",
        "Shapes a chart draws under its own words are not read; only the surfaces of elements are",
        "A ::before or ::after is read behind the words of its own element, not where it reaches past it",
        "Words at rest only: no hover, press or focus",
      ],
    },
    null,
    2,
  )}\n`,
);
if (found.size > 0) {
  const detail = [...found]
    .sort()
    .map(
      ([key, v]) =>
        `${key} (${v.impact}, ${String(v.nodes)} elements: ${v.help})${v.elements.map((element) => `\n  ${element}`).join("")}`,
    );
  console.error(`Accessibility audit failed: ${String(found.size)} violations.\n${detail.join("\n")}`);
  process.exit(1);
}
console.log(
  `Accessibility audit passed: ${String(screens)} screens, no violation. ${String(measuredWords)} words axe could not judge were measured, ${String(valueCardWords)} of them on the value card; the closest has ${(closest as { note: string } | null)?.note ?? "none"}.`,
);
