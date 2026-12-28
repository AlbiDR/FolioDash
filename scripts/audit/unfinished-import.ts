// Runs the real import page and Session against FakeGoogle, never a live account: an import with an older month is left,
// found again with its answers, and saved once although Google's answer is lost.
import { runSyntheticJourney } from "../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Unfinished import",
  entry: "tests/fixtures/history/unfinished-browser.ts",
  directory: "dist/acceptance/unfinished-import-audit",
  port: Number(process.env["FOLIODASH_UNFINISHED_IMPORT_AUDIT_PORT"] ?? 4198),
  readySelector: ".list-row",
  run: async ({ evaluate, waitFor, check, click, text }) => {
    const shows = (words: string): Promise<void> =>
      waitFor(async () => (await evaluate(text(words))) === true, `"${words}"`);
    // A part on its way out is inert, and the picture of the step before is only for the eye.
    const fill = async (selector: string, value: string): Promise<void> => {
      await waitFor(
        async () =>
          (await evaluate(
            `(()=>{const n=[...document.querySelectorAll(${JSON.stringify(selector)})].find(n=>!n.closest('[inert],.step-copy'));if(!n)return false;n.value=${JSON.stringify(value)};n.dispatchEvent(new Event('input',{bubbles:true}));return true})()`,
          )) === true,
        selector,
      );
    };
    const type = async (day: string, value: string): Promise<void> => {
      await click("Type a month");
      await fill(".type-month input[type=date]", day);
      await fill(".type-month input[id*='-value-']", value);
      await click("Add to your history");
      await waitFor(
        async () => (await evaluate("!document.querySelector('.type-month:not(.step-copy *)')")) === true,
        `the list with ${day}`,
      );
    };
    await click("Add several or older statements");
    await shows("Start with what you have");
    await type("2025-11-30", "950,00");
    await shows("30 November 2025");
    await shows("December 2025");
    await check("document.body.innerText.includes('No statement')", "the missing month is named");
    await click("Continue");
    await fill(".money-page input[type=text]", "900,00");
    await evaluate("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))");
    await evaluate("window.syntheticHistory.reopen()");
    await shows("You have an unfinished import");
    await check("window.syntheticHistory.dates().join(',')==='2026-01-31'", "an unfinished import saved nothing");
    await click("Go on");
    await shows("Money in and out");
    await check(
      "[...document.querySelectorAll('.money-page input[type=text]')].some(n=>n.value==='900,00')",
      "the answer given before is still there",
    );
    await evaluate(
      "[...document.querySelectorAll('.money-page input[type=checkbox], .money-page label')].filter(n=>n.matches('input[type=checkbox]')?!n.checked:n.textContent.includes('No money moved')).forEach(n=>(n.querySelector?.('input')??n).click())",
    );
    await shows("Everything is answered.");
    await click("Continue");
    await shows("Confirm and save 1 statement");
    await evaluate("window.syntheticHistory.loseNextAnswer()");
    await click("Confirm and save 1 statement");
    // The answer is lost, so the save is looked for in the spreadsheet and found: it is never sent twice.
    await shows("All selected statements are saved");
    await check(
      "window.syntheticHistory.dates().join(',')==='2025-11-30,2026-01-31'",
      "the older month is saved once, before the saved one",
    );
    await check(
      "JSON.stringify(window.syntheticHistory.values())==='[[95000],[100000]]'",
      "the value of the saved statement is as it was",
    );
    await waitFor(
      async () => (await evaluate("!window.syntheticHistory.kept()")) === true,
      "the kept import forgotten",
    );
    await evaluate("window.syntheticHistory.reopen()");
    await shows("Add several or older statements");
    await check("!document.body.innerText.includes('unfinished import')", "a finished import is not offered again");
  },
});
console.log(`Synthetic unfinished import passed: ${String(assertions)} assertions.`);
