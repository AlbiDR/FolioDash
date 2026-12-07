// Runs the real Preact component and Session against FakeGoogle, never a live account.
import { runSyntheticJourney } from "../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Backfill recovery",
  entry: "tests/fixtures/backfill-browser.ts",
  directory: "dist/acceptance/backfill-audit",
  port: Number(process.env["FOLIODASH_BACKFILL_AUDIT_PORT"] ?? 4198),
  readySelector: "#backfill-date",
  run: async ({ evaluate, waitFor, check, click }) => {
    await evaluate(
      `(()=>{const fields={'backfill-date':'2025-12-31','backfill-name-1':'Synthetic Fund A','backfill-isin-1':'US0378331005','backfill-value-1':'1.000,00'};for(const [id,value] of Object.entries(fields)){const input=document.getElementById(id);input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))}})()`,
    );
    await evaluate("document.querySelector('.backfill-entry form').requestSubmit()");
    await waitFor(
      async () => (await evaluate("!!document.querySelector('.questions input[type=text]')")) === true,
      "opening balances",
    );
    await evaluate(
      "(()=>{const input=document.querySelector('.questions input[type=text]');input.value='1.000,00';input.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await click("Keep these answers and continue");
    await waitFor(
      async () => (await evaluate("document.body.innerText.includes('Earlier month reviewed')")) === true,
      "reviewed earlier month",
    );
    await click("Review movements to first saved month");
    await waitFor(
      async () => (await evaluate("document.querySelectorAll('.questions .choice input').length===2")) === true,
      "boundary movements",
    );
    await evaluate("document.querySelectorAll('.questions .choice input')[1].click()");
    await click("Keep these answers and continue");
    await waitFor(
      async () => (await evaluate("document.body.innerText.includes('Review changes before saving')")) === true,
      "backfill confirmation",
    );
    await check("window.syntheticBackfill.dates().join(',')==='2026-01-31'", "preview does not save");
    await click("Confirm and save earlier statement");
    await waitFor(
      async () => (await evaluate("document.body.innerText.includes('Do not submit this change again')")) === true,
      "uncertain save outcome",
    );
    await check(
      "window.syntheticBackfill.pending()!==null && ![...document.querySelectorAll('button')].some(button=>button.textContent==='Confirm and save earlier statement')",
      "unknown save blocks resubmission",
    );
    await click("Check what happened");
    await waitFor(
      async () => (await evaluate("document.body.innerText.includes('History saved and checked.')")) === true,
      "checked save result",
    );
    await check(
      "window.syntheticBackfill.dates().join(',')==='2025-12-31,2026-01-31' && window.syntheticBackfill.pending()===null",
      "checked save reads back both statements",
    );
    await check("document.querySelector('.notice-success button').disabled", "restore needs explicit consent");
    await evaluate("document.querySelector('.notice-success input[type=checkbox]').click()");
    await click("Restore the history from before this change");
    await waitFor(
      async () => (await evaluate("document.body.innerText.includes('Do not submit this change again')")) === true,
      "uncertain restore outcome",
    );
    await check("window.syntheticBackfill.pending()!==null", "unknown restore retains a receipt");
    await click("Check what happened");
    await waitFor(
      async () =>
        (await evaluate("document.body.innerText.includes('The previous history was restored and checked.')")) === true,
      "checked recovery result",
    );
    await check(
      "window.syntheticBackfill.dates().join(',')==='2026-01-31' && window.syntheticBackfill.pending()===null",
      "recovery restores the original history and clears the receipt",
    );
  },
});
console.log(`Synthetic rendered backfill recovery passed: ${String(assertions)} assertions.`);
