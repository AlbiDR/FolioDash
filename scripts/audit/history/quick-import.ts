// Runs the real cash-question step against a synthetic ledger, never a live account.
import { runSyntheticJourney } from "../../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Quick import",
  entry: "tests/fixtures/quick-browser.ts",
  directory: "dist/acceptance/quick-audit",
  port: Number(process.env["FOLIODASH_QUICK_AUDIT_PORT"] ?? 4203),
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
      `JSON.stringify(${buttons})==='["No money moved, save","Yes, money went in or out"]' && document.querySelector('.quick-decision button.primary')?.textContent.trim()==='No money moved, save'`,
      "a routine statement offers one save first, with the way to enter money beside it, inside the question",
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

    // Going in or out leaves the quick path: its fields appear and the ordinary confirmation returns.
    await click("Yes, money went in or out");
    await waitFor(
      async () =>
        (await evaluate(
          `JSON.stringify(${buttons})==='["Confirm and record"]' && document.querySelectorAll('.fund-question input[type=text]').length>0 && document.activeElement?.closest('.fund-question')!==null`,
        )) === true,
      "money fields with the ordinary confirmation",
    );
    await check("!window.syntheticQuick.recorded()", "choosing to enter money records nothing");

    // The quick save keeps every fund and records no money.
    await mount("routine");
    await click("No money moved, save");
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
    await check(
      `JSON.stringify(${buttons})==='["Confirm and record"]'`,
      "a statement with a new fund offers no quick save",
    );
    await click("Confirm and record");
    await check("!window.syntheticQuick.recorded()", "unanswered questions still block the record");
  },
}).then((count) => count);
console.log(`Synthetic rendered quick import passed: ${String(assertions)} assertions.`);
