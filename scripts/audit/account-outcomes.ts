// Runs the real Your data screen and Session against FakeGoogle, never a live account.
import { setTimeout as delay } from "node:timers/promises";
import { runSyntheticJourney } from "../lib/synthetic-harness.ts";
import { WAIT } from "../lib/audit-timing.ts";

const assertions = await runSyntheticJourney({
  name: "Your data outcomes",
  entry: "tests/fixtures/account-browser.ts",
  directory: "dist/acceptance/account-audit",
  port: Number(process.env["FOLIODASH_ACCOUNT_AUDIT_PORT"] ?? 4202),
  readySelector: "#account-connection-heading",
  run: async ({ evaluate, waitFor, check, click, text, call }) => {
    const seen = async (value: string, label: string): Promise<void> => {
      await waitFor(async () => (await evaluate(text(value))) === true, label);
    };
    const idle = async (): Promise<void> => {
      await waitFor(
        async () => (await evaluate("document.querySelector('.status')?.getAttribute('data-busy')==='false'")) === true,
        "idle screen",
      );
    };

    // Signed out: nothing exists until the owner chooses to connect.
    await check("window.syntheticAccount.mode()==='signed-out'", "starts signed out");
    await check(
      "!document.querySelector('#account-health-heading') && !document.querySelector('#account-maintenance-heading')",
      "verification and maintenance are absent while signed out",
    );
    // This sheet starts outside the folder, like every portfolio from before the folder existed.
    await evaluate("window.syntheticAccount.refuseNextFolder()");
    await click("Continue with Google");
    await seen("Your Google Sheet is ready", "created sheet");
    await check(
      "window.syntheticAccount.mode()==='online' && window.syntheticAccount.workbookExists()",
      "connecting creates one workbook and goes online",
    );
    await evaluate("window.syntheticAccount.addStatement()");
    await waitFor(async () => (await evaluate("window.syntheticAccount.statements()===1")) === true, "saved statement");

    // Sync, verify and organize report their own outcomes.
    // Two sheets: on a wide screen each action is a compact control at the foot of its words; on a phone it is full width.
    await call("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
    // The page has no navigation, so the content takes the column beside the one the real navigation fills.
    await evaluate("document.getElementById('root').style.gridColumn='2'");
    await delay(WAIT.layout);
    await check(
      "(()=>{const cards=[...document.querySelectorAll('.card-plain > .facts > div')].map(e=>e.getBoundingClientRect());return cards.length===3&&cards.every(r=>Math.abs(r.top-cards[0].top)<1&&Math.abs(r.height-cards[0].height)<1)&&cards[0].right<=cards[1].left&&cards[1].right<=cards[2].left})()",
      "storage facts align in one row on a wide screen",
    );
    try {
      await check(
        "(()=>{const rows=['.account-health','.account-maintenance'].map(selector=>{const section=document.querySelector(selector);const rect=part=>section.querySelector(':scope > '+part).getBoundingClientRect();return{box:section.getBoundingClientRect(),button:rect('button'),title:rect('.card-title'),sentence:rect('.card-subtitle')}});const level=Math.abs(rows[0].box.top-rows[1].box.top)>2||Math.abs(rows[0].button.bottom-rows[1].button.bottom)<2;return level&&rows.every(row=>row.button.top>=row.sentence.bottom&&Math.abs(row.button.left-row.title.left)<1&&row.button.width<row.box.width*0.6)})()",
        "Your data actions stand under their words, compact and on one line",
      );
    } catch (error) {
      const measured = await evaluate(
        "JSON.stringify(['.account-health','.account-maintenance'].map(selector=>{const section=document.querySelector(selector);const rect=element=>{const r=element.getBoundingClientRect();return[r.left,r.top,r.right,r.bottom].map(Math.round)};return{selector,box:rect(section),button:rect(section.querySelector(':scope > button')),title:rect(section.querySelector(':scope > .card-title')),sentence:rect(section.querySelector(':scope > .card-subtitle'))}}))",
      );
      throw new Error(`${error instanceof Error ? error.message : String(error)} (measured ${String(measured)})`, {
        cause: error,
      });
    }
    await check(
      "(()=>{const forget=[...document.querySelectorAll('.card-plain > .confirm-action > .confirm-rest > button')].find(button=>button.textContent.trim()==='Forget this device');return !!forget&&forget.getBoundingClientRect().width<forget.closest('.card-plain').getBoundingClientRect().width*0.45})()",
      "Forget this device is a compact control, not a bar",
    );
    await call("Emulation.setDeviceMetricsOverride", { width: 390, height: 900, deviceScaleFactor: 1, mobile: true });
    await delay(WAIT.layout);
    await check(
      "(()=>{const button=document.querySelector('.account-health > button').getBoundingClientRect();return button.width>250})()",
      "on a phone the Your data action stays full width",
    );
    await call("Emulation.setDeviceMetricsOverride", { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
    await idle();
    await click("Sync now");
    await seen("Already up to date", "sync result");
    await click("Check my history");
    await seen("Saved records are valid", "verification result");
    await check(
      "document.querySelector('.account-health .notice-success, .account-health .review-adjustments')!==null",
      "a valid history is reported as a success",
    );
    await seen("Organizing also creates a FolioDash folder", "the move is announced beforehand");
    await check(
      "!window.syntheticAccount.inFolder() && window.syntheticAccount.folders()===0",
      "an older sheet is not moved before it is asked for",
    );
    await click("Organize your data");
    await seen("Your data is organized", "organization result");
    await seen("Your sheet is now in your FolioDash folder", "the move is reported");
    await check("window.syntheticAccount.inFolder()", "organizing puts the sheet in its folder");
    await seen("Open your FolioDash folder", "the folder can be opened");
    await waitFor(
      async () => (await evaluate("!document.body.innerText.includes('Organizing also')")) === true,
      "the announcement goes once the sheet is in its folder",
    );
    await idle();

    // Two folders and a sheet in neither: the person chooses, and nothing is guessed.
    await evaluate("window.syntheticAccount.scatterFolders()");
    await click("Organize your data");
    await seen("Two FolioDash folders were found", "the choice between folders");
    await check("!window.syntheticAccount.inFolder()", "no folder is guessed");
    await idle();
    await evaluate(
      "[...document.querySelectorAll('.account-maintenance button')].find(button=>button.textContent.startsWith('Use the one from')).click()",
    );
    await waitFor(
      async () => (await evaluate("window.syntheticAccount.inFolder()")) === true,
      "the chosen folder holds the sheet",
    );
    await idle();

    // A refused session is a known non-write: the saved copy stays, and the next step is to reconnect.
    await evaluate("window.syntheticAccount.refuseNextRead()");
    await click("Sync now");
    await seen("Reconnect with Google", "refused session");
    await check("window.syntheticAccount.statements()===1", "a refused sync leaves the saved copy untouched");
    await check(
      "[...document.querySelectorAll('button')].some(button=>button.textContent.includes('Reconnect with Google'))",
      "a refused sync offers reconnecting",
    );
    await idle();
    await click("Reconnect with Google");
    await seen("Already up to date", "reconnected");

    // A lost connection says so, keeps the copy and offers a way back.
    await evaluate("window.syntheticAccount.loseNextRead()");
    await click("Sync now");
    await seen("Could not reach your Google Sheet", "lost connection");
    await check(
      "window.syntheticAccount.statements()===1 && document.body.innerText.includes('Your saved copy was not changed.')",
      "a lost connection keeps the saved copy and says so",
    );
    await idle();

    // Maintenance with a lost answer is not claimed as done.
    await evaluate("window.syntheticAccount.loseNextWrite()");
    await click("Organize your data");
    await seen("Organization not confirmed", "unconfirmed organization");
    await check(
      "window.syntheticAccount.statements()===1",
      "an unconfirmed organization leaves the portfolio history alone",
    );
    await idle();

    // The Google workbook vanishes: the device copy is offered back only with explicit consent.
    await evaluate("window.syntheticAccount.deleteWorkbook()");
    await click("Sync now");
    await waitFor(
      async () => (await evaluate("window.syntheticAccount.sheet()==='missing'")) === true,
      "missing workbook noticed",
    );
    await idle();
    await seen("Restore your Google Sheet", "restore offer");
    await seen("Your sheet cannot be opened.", "why restore is offered");
    await check(
      "[...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Restore from this device').disabled",
      "restore stays disabled until confirmed",
    );
    await check("window.syntheticAccount.statements()===1", "the device copy is kept while the sheet is missing");
    await evaluate("document.querySelector('.card input[type=checkbox]').click()");
    await check(
      "![...document.querySelectorAll('button')].find(button=>button.textContent.trim()==='Restore from this device').disabled",
      "confirmation enables restore",
    );
    await click("Restore from this device");
    await seen("Your spreadsheet was restored", "restored sheet");
    await check(
      "window.syntheticAccount.workbookExists() && window.syntheticAccount.sheet()==='ok' && window.syntheticAccount.statements()===1",
      "restore writes a new workbook, reads it back and keeps the history",
    );
    await waitFor(
      async () => (await evaluate("!document.body.innerText.includes('Restore your Google Sheet')")) === true,
      "the restore offer clears once the sheet is healthy",
    );
    await idle();

    // Forgetting is a confirmed, reversible-until-chosen step that leaves Google untouched.
    const googleBefore = await evaluate("window.syntheticAccount.googleWorkbooks()");
    await click("Forget this device");
    await seen("Forget this device?", "forget confirmation");
    await click("Keep it");
    await check(
      "window.syntheticAccount.mode()==='online' && window.syntheticAccount.statements()===1",
      "keeping the device changes nothing",
    );
    await click("Forget this device");
    await click("Yes, forget this device");
    await seen("This device was forgotten", "forgotten device");
    await check(
      "window.syntheticAccount.mode()==='signed-out' && window.syntheticAccount.statements()===0",
      "forgetting clears this device",
    );
    await check(
      `window.syntheticAccount.googleWorkbooks()===${String(googleBefore)} && ${String(googleBefore)}>0`,
      "forgetting leaves the Google workbook in place",
    );
    await check(
      "document.body.innerText.includes('Your Google Sheet is unchanged.')",
      "forgetting says the Google Sheet is unchanged",
    );
  },
}).then((count) => count);
console.log(`Synthetic rendered Your data outcomes passed: ${String(assertions)} assertions.`);
