// Runs the real Preact expenses view and ExpenseSession against FakeGoogle, never a live account.
import { runSyntheticJourney } from "../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Expense recovery",
  entry: "tests/fixtures/expense-browser.ts",
  directory: "dist/acceptance/expense-audit",
  port: Number(process.env["FOLIODASH_EXPENSE_AUDIT_PORT"] ?? 4199),
  readySelector: ".expense-save-button",
  run: async ({ evaluate, waitFor, check, click, text }) => {
    // A refusal known not to have committed keeps the draft and allows another attempt.
    await evaluate("window.syntheticExpenses.refuseNextWrite()");
    await click("No costs today");
    await click("Save day");
    await waitFor(async () => (await evaluate(text("Google refused this save"))) === true, "refused save message");
    await check(
      "window.syntheticExpenses.commands()===0 && !window.syntheticExpenses.pending()",
      "a refused save records nothing and leaves no unknown receipt",
    );
    await check(
      "![...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Check save outcome')",
      "a refused save offers no outcome check",
    );
    await check(
      "!document.querySelector('.expense-save-button').disabled",
      "the draft can be saved again after a refusal",
    );

    // A request lost before Google is unknown for good; once Google confirms it absent it can be discarded.
    await evaluate("window.syntheticExpenses.loseNextRequest()");
    await click("Save day");
    // The entry card's own outcome actions are used; a leaving notice may still show a copy for a moment.
    const inFeedback = (label: string): string =>
      `[...document.querySelectorAll('.expense-save-feedback button')].find(button=>button.textContent.trim()===${JSON.stringify(label)})`;
    for (const label of ["It never arrived", "Discard and keep amounts"]) {
      await waitFor(async () => (await evaluate(`!!${inFeedback(label)}`)) === true, `${label} offered`);
      await evaluate(`${inFeedback(label)}.click()`);
    }
    await waitFor(async () => (await evaluate(text("so it was discarded"))) === true, "discarded save message");
    await check(
      "window.syntheticExpenses.commands()===0 && !window.syntheticExpenses.pending()",
      "a discarded save leaves no receipt and records nothing",
    );
    await check(
      "!document.querySelector('.expense-save-button').disabled && document.getElementById('expense-0').value==='0,00'",
      "the discarded save's amounts are back in the form, ready to save",
    );

    // A lost answer is unknown: the entry is held and only the original save is checked.
    await evaluate("window.syntheticExpenses.loseAnswerAndFirstCheck()");
    await click("Save day");
    await waitFor(
      async () =>
        (await evaluate(
          "[...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Check save outcome')",
        )) === true,
      "unknown save outcome",
    );
    await check("window.syntheticExpenses.pending()===true", "an unknown save retains a receipt");
    await check(
      "[...document.querySelectorAll('.expense-week-list button')].every(button=>button.disabled)",
      "days are locked while the outcome is unknown",
    );
    const appendsBefore = await evaluate("window.syntheticExpenses.appends()");
    await click("Check save outcome");
    await waitFor(
      async () => (await evaluate(text("Saved to your spreadsheet.") + "||" + text("Your entry is saved."))) === true,
      "checked save result",
    );
    await check(
      "window.syntheticExpenses.commands()===1 && window.syntheticExpenses.pending()===false",
      "the lost answer is confirmed once, without a second write",
    );
    await check(
      "![...document.querySelectorAll('button')].some(button=>button.textContent.trim()==='Check save outcome')",
      "the outcome check disappears once settled",
    );
    await check(
      `window.syntheticExpenses.appends()===${String(appendsBefore)}`,
      "the check read the original without appending again",
    );

    // Two devices write the same day: neither version replaces the other until the owner resolves it.
    await waitFor(
      async () => (await evaluate("!document.body.innerText.includes('Check original save')")) === true,
      "settled save notice leaving",
    );
    await click("Show amounts to edit");
    await waitFor(
      async () =>
        (await evaluate("!!document.getElementById('expense-0') && !document.getElementById('expense-0').readOnly")) ===
        true,
      "editable day",
    );
    // The as-it-comes journey: adding to a blank category on a recorded day is an addition, saved in one step without a correction review.
    await evaluate(
      "(()=>{const input=document.getElementById('expense-3');input.value='12,50';input.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await check(
      "[...document.querySelectorAll('.expense-save-button')].some(button=>button.textContent.trim()==='Save added expenses')",
      "filling a blank category offers Save added expenses, not a correction",
    );
    await click("Save added expenses");
    await waitFor(
      async () => (await evaluate(text("Saved to your spreadsheet.") + "||" + text("Your entry is saved."))) === true,
      "added expense saved",
    );
    await check(
      "!document.querySelector('.expense-review') && window.syntheticExpenses.commands()===2",
      "an addition saves directly with no review step",
    );
    await waitFor(
      async () => (await evaluate("!document.body.innerText.includes('Check original save')")) === true,
      "settled addition notice leaving",
    );
    await click("Show amounts to edit");
    await waitFor(
      async () =>
        (await evaluate("!!document.getElementById('expense-0') && !document.getElementById('expense-0').readOnly")) ===
        true,
      "editable day after addition",
    );
    // The record is confirmed first. A readable tab that Google then refuses is said as that, never as a failed save.
    await evaluate("window.syntheticExpenses.refuseNextView()");
    await evaluate(
      "(()=>{const input=document.getElementById('expense-4');input.value='3,00';input.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await click("Save added expenses");
    await waitFor(
      async () => (await evaluate(text("Its readable expense view needs a refresh"))) === true,
      "the readable view said to need a refresh",
    );
    await check(
      "window.syntheticExpenses.commands()===3 && !window.syntheticExpenses.pending() && !document.querySelector('.notice-unknown')",
      "a refused readable view leaves the entry saved and nothing to check",
    );
    await click("Show amounts to edit");
    await waitFor(
      async () =>
        (await evaluate("!!document.getElementById('expense-0') && !document.getElementById('expense-0').readOnly")) ===
        true,
      "editable day after the refused view",
    );
    await evaluate("window.syntheticExpenses.raceFromAnotherDevice()");
    await evaluate(
      "(()=>{const input=document.getElementById('expense-0');input.value='5,00';input.dispatchEvent(new Event('input',{bubbles:true}))})()",
    );
    await click("Review correction");
    await waitFor(
      async () => (await evaluate(text("Review your correction"))) === true,
      "correction review before the race",
    );
    await click("Confirm correction");
    await waitFor(async () => (await evaluate(text("also changed on another device"))) === true, "conflict message");
    await check(
      "window.syntheticExpenses.conflicts()===1 && window.syntheticExpenses.pending()===false",
      "a collision is a known conflict, not an unknown outcome",
    );
    await check("window.syntheticExpenses.commands()===5", "both versions are kept in history");
    await check(text("Conflicting versions"), "the day is labelled as conflicting");
    await check(
      "[...document.querySelectorAll('.expense-entry-card input[type=text], #expense-0')].every(input=>input.disabled)",
      "entry fields are locked until a version is chosen",
    );
    await check(
      "!!document.querySelector('.notice-warning:not(.expense-conflict)') && !![...document.querySelectorAll('.expense-conflict details')].length",
      "the conflict list shows both saved versions",
    );
    await check(
      "[...document.querySelectorAll('.expense-conflict')].length===1 && document.querySelectorAll('.expense-conflict details').length===2",
      "exactly two versions are offered",
    );
    await evaluate("document.querySelector('.expense-conflict details').open=true");
    await check(
      "[...document.querySelectorAll('.expense-conflict button:not(.reveal-gate-show)')].every(button=>button.disabled)",
      "versions cannot be reviewed over an unsaved draft",
    );
    await click("Discard draft");
    await check(
      "[...document.querySelectorAll('.expense-conflict button:not(.reveal-gate-show)')].every(button=>!button.disabled)",
      "discarding the draft allows a version to be reviewed",
    );
    await click("Review this version");
    await waitFor(
      async () => (await evaluate(text("Review these amounts, then save the correction"))) === true,
      "version review",
    );
    await waitFor(
      async () =>
        (await evaluate("!!document.getElementById('expense-0') && !document.getElementById('expense-0').disabled")) ===
        true,
      "unlocked editor",
    );
    await check(
      "!document.getElementById('expense-0').disabled",
      "choosing a version unlocks the editor for a resolving correction",
    );
    await click("Save resolution");
    await waitFor(
      async () => (await evaluate(text("Resolve these conflicting versions?"))) === true,
      "resolution review",
    );
    await check("window.syntheticExpenses.conflicts()===1", "review alone does not resolve the conflict");
    await click("Confirm correction");
    await waitFor(
      async () => (await evaluate("window.syntheticExpenses.conflicts()===0")) === true,
      "resolved conflict",
    );
    await check(
      "window.syntheticExpenses.commands()===6 && !window.syntheticExpenses.pending()",
      "resolution is one new revision and earlier versions remain",
    );
    // The notice folds away in 300ms, so it is waited for, not read in the frame of the answer.
    await waitFor(
      async () => (await evaluate("!document.querySelector('.expense-conflict')")) === true,
      "the conflict card clears once resolved",
    );
  },
});
console.log(`Synthetic rendered expense recovery passed: ${String(assertions)} assertions.`);
