// Runs the real cash-question step against a synthetic ledger, never a live account.
import { runSyntheticJourney } from "../lib/synthetic-harness.ts";

const assertions = await runSyntheticJourney({
  name: "Sale and reopening",
  entry: "tests/fixtures/sale-browser.ts",
  directory: "dist/acceptance/sale-audit",
  readySelector: ".fund-question",
  run: async ({ evaluate, waitFor, check, click, text }) => {
    // Values reach the page as percent-encoded text, which holds only characters that are inert inside a JavaScript string literal.
    const literal = (value: string): string =>
      `decodeURIComponent('${encodeURIComponent(value).replace(/'/g, "%27")}')`;
    const type = async (selector: string, value: string): Promise<void> => {
      await evaluate(
        `(()=>{const input=document.querySelector(${literal(selector)});input.value=${literal(value)};input.dispatchEvent(new Event('input',{bubbles:true}))})()`,
      );
    };
    const choose = async (selector: string): Promise<void> => {
      await evaluate(`document.querySelector(${literal(selector)}).click()`);
    };
    await check("document.querySelectorAll('.fund-question').length===4", "all four funds are asked about");
    const progress = async (value: number, label: string): Promise<void> => {
      await waitFor(
        async () =>
          (await evaluate(
            `document.querySelector('.rail-progress').value===${String(value)} && document.querySelector('.rail-progress').max===4 && document.querySelector('.rail-status').textContent.startsWith('${String(value)} of 4 funds answered')`,
          )) === true,
        label,
      );
    };
    // The running summary starts empty and keeps count as each fund is answered.
    await progress(0, "running summary before any answer");
    await check(
      "document.querySelector('.questions-rail .facts').textContent.includes('Net invested before') && document.querySelector('.rail-waiting')!==null",
      "the summary shows where the portfolio stands and waits to show where it will stand",
    );

    // Nothing is recorded until every branch has its own explicit answer.
    await click("Continue");
    await check(
      "!window.syntheticSale.recorded() && !!document.querySelector('[data-spoken=urgent]')",
      "unanswered sale, zero and reopening questions block recording",
    );
    await check(
      text("Confirm whether you sold all of this fund"),
      "a missing fund must be confirmed sold or still held",
    );
    await check(text("Say whether you hold this fund again."), "a returning fund must be confirmed held again");

    await waitFor(
      async () =>
        (await evaluate("document.activeElement.matches('.questions-head .choice .yes-or-no button')")) === true,
      "the first question without an answer takes the focus",
    );

    // Full sale: the proceeds are required; an explicit zero is a real answer.
    await choose('[role=group][aria-label^="Did you sell all of"] > button:nth-of-type(1)');
    await check(
      "!!document.querySelector('[id$=\"sale-proceeds-US0378331005\"]')",
      "choosing a full sale asks for the total received",
    );
    await click("Continue");
    await check(
      text("Enter the total money received from selling this fund, not just the profit"),
      "a sale without proceeds is refused",
    );
    await type('[id$="sale-proceeds-US0378331005"]', "0");
    await progress(1, "running summary after the sold fund");

    // Zero value: keeping it active is the default; closing it asks for proceeds and drops the money-movement fields.
    await check(
      "document.querySelector('[role=group][aria-label^=\"Do you still hold\"] > [aria-pressed=true]').textContent.trim()==='Yes'",
      "a zero-value fund defaults to staying active",
    );
    await choose('[role=group][aria-label^="Do you still hold"] > button:nth-of-type(2)');
    await check(
      "!!document.querySelector('[id$=\"sale-proceeds-AU0000XVGZA3\"]')",
      "closing a zero-value fund asks for the total received",
    );
    await type('[id$="sale-proceeds-AU0000XVGZA3"]', "120,00");
    await progress(2, "running summary after the zero-value fund");

    // Reopening is an explicit confirmation, then the shared money question applies.
    await choose('[role=group][aria-label^="Do you hold"] > button:nth-of-type(2)');
    await waitFor(
      async () => (await evaluate(text("Then this update cannot be saved."))) === true,
      "a returning fund that is not held says that the update cannot be saved",
    );
    await choose('[role=group][aria-label^="Do you hold"] > button:nth-of-type(1)');
    await choose('[role=group][aria-label^="Did you buy or sell any funds"] > button:nth-of-type(1)');
    await check(
      "document.querySelectorAll('.fund-question input[id*=\"-in-\"]').length>0",
      "money moved asks reopened and held funds for amounts",
    );
    await choose('[role=group][aria-label^="Did you buy or sell any funds"] > button:nth-of-type(2)');
    await waitFor(
      async () =>
        (await evaluate("document.querySelectorAll('.fund-question input[id*=\"-in-\"]').length===0")) === true,
      "money fields leaving",
    );
    await check(
      "document.querySelector('[role=group][aria-label^=\"Did you buy or sell any funds\"] > [aria-pressed=true]').textContent.trim()==='No'",
      "no money moved removes those fields",
    );

    await waitFor(
      async () =>
        (await evaluate(
          "document.querySelector('.rail-progress').value===4 && document.querySelector('.rail-status').textContent.startsWith('Every fund is answered') && !document.querySelector('.rail-waiting')",
        )) === true,
      "running summary once every fund is answered",
    );

    // Recording: every branch becomes the right command, and the zero-value or sold funds close with their proceeds.
    await check("!window.syntheticSale.recorded()", "answers alone record nothing");
    await click("Continue");
    await waitFor(async () => (await evaluate(text("Is this right?"))) === true, "what the answers come to");
    await check("!window.syntheticSale.recorded()", "seeing what they come to records nothing");
    await click("Yes, save it");
    await waitFor(async () => (await evaluate("window.syntheticSale.recorded()")) === true, "recorded statement");
    const march = "JSON.stringify(window.syntheticSale.march())";
    await check(
      `${march}.includes('"US0378331005":{"action":"Close","status":"closed","value":0,"moneyOut":0,"moneyIn":0}')`,
      "a fully sold fund closes with an explicit zero of proceeds",
    );
    await check(
      `${march}.includes('"AU0000XVGZA3":{"action":"Close","status":"closed","value":0,"moneyOut":12000,"moneyIn":0}')`,
      "a zero-value fund closed as sold records its proceeds",
    );
    await check(
      `${march}.includes('"US5949181045":{"action":"Reopen","status":"active","value":50000')`,
      "a returning fund is reopened and active",
    );
    await check(
      `${march}.includes('"US0231351067":{"action":"Keep","status":"active"')`,
      "a continuing fund stays active",
    );
    // What the summary promised is what was recorded.
    await check(
      "(()=>{const text=[...document.querySelectorAll('.questions-rail .facts > div')].find(row=>row.textContent.includes('Net invested after')).querySelector('dd').textContent;const shown=Math.round(parseFloat(text.replace('\\u2212','-').replace(/[^0-9,\\-]/g,'').replace(',','.'))*100);return Number.isFinite(shown)&&shown===window.syntheticSale.marchInvested()})()",
      "the summary's net invested after equals the total the recorded statement holds",
    );
  },
}).then((count) => count);
console.log(`Synthetic rendered sale and reopening passed: ${String(assertions)} assertions.`);
