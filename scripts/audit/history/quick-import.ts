// Runs the real cash-question step against a synthetic ledger, never a live account.
import { runSyntheticJourney } from "../../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Quick import",
  entry: "tests/fixtures/quick-browser.ts",
  directory: "dist/acceptance/quick-audit",
  readySelector: ".questions-rail",
  run: async ({ evaluate, waitFor, check, click }) => {
    const buttons =
      "[...document.querySelectorAll('.quick-decision button, .questions-rail button')].map((button)=>button.textContent.trim())";
    const mount = async (kind: string): Promise<void> => {
      await evaluate(`window.syntheticQuick.mount('${kind}')`);
      await waitFor(async () => (await evaluate("!!document.querySelector('.questions-rail')")) === true, "step");
    };

    // The routine day: the same funds as before offer one action, and the detour stays one click away.
    await check(
      `JSON.stringify(${buttons})==='["No","Yes, I bought or sold"]' && document.querySelector('.quick-decision button.primary')?.textContent.trim()==='No'`,
      "a routine statement offers the answer no first, with the way to enter money beside it, inside the question",
    );
    await check(
      "!document.querySelector('.rail-waiting') && document.querySelector('.questions-rail .facts').textContent.includes('Net invested after')",
      "the summary already shows where the portfolio will stand",
    );
    await check(
      "!document.querySelector('.rail-progress') && document.querySelector('.rail-status').textContent.startsWith('Same funds')",
      "the summary says nothing else needs answering instead of counting unanswered funds",
    );
    await check("!window.syntheticQuick.recorded()", "offering the action records nothing");

    // Going in or out leaves the quick path: its fields appear and the ordinary way on returns.
    await click("Yes, I bought or sold");
    await waitFor(
      async () =>
        (await evaluate(
          `JSON.stringify(${buttons})==='["Continue"]' && document.querySelectorAll('.fund-question input[type=text]').length>0 && document.activeElement?.closest('.fund-question')!==null`,
        )) === true,
      "money fields with the ordinary way on",
    );
    await check("!window.syntheticQuick.recorded()", "choosing to enter money records nothing");

    // Saying no keeps every fund and records no money.
    await mount("routine");
    await click("No");
    await waitFor(
      async () => (await evaluate("document.body.textContent.includes('Is this right?')")) === true,
      "check",
    );
    await check("!window.syntheticQuick.recorded()", "seeing what the statement comes to records nothing");
    await click("Yes, save it");
    await waitFor(async () => (await evaluate("window.syntheticQuick.recorded()")) === true, "recorded statement");
    const latest = "JSON.stringify(window.syntheticQuick.latest())";
    await check(
      `${latest}.includes('"date":"2026-11-29"') && ${latest}.includes('"count":3')`,
      "one statement is added",
    );
    await check(
      `${latest}.includes('"US0378331005":{"action":"Keep","moneyIn":0,"moneyOut":0}') && ${latest}.includes('"AU0000XVGZA3":{"action":"Keep","moneyIn":0,"moneyOut":0}')`,
      "every fund is kept with no money in or out",
    );

    // A new fund needs its own answer, so the full review is the only way through.
    await mount("new-fund");
    await check(`JSON.stringify(${buttons})==='["Continue"]'`, "a statement with a new fund offers no quick answer");
    await click("Continue");
    await check("!window.syntheticQuick.recorded()", "unanswered questions still block the record");
  },
}).then((count) => count);
console.log(`Synthetic rendered quick import passed: ${String(assertions)} assertions.`);
